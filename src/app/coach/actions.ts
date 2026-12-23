"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { nextPhase, getCurrentPhase } from "@/lib/phase";
import {
  sendMilestoneAchievedEmail,
  sendCoachCancelledSessionEmail,
  sendEmergencyCancelledSessionEmail,
  sendClientCancelledSessionEmail,
  sendDayBlockedEmail,
  sendRequestCounteredEmail,
  sendSessionRescheduledEmail,
  sendSessionBookedEmail,
} from "@/lib/email";
import { isLateCancellation, lateCancellationFeeAmount } from "@/lib/cancellation";
import { parseNutritionDetails } from "@/lib/nutrition-session";
import { cadenceMatchesWeek, DAY_NAMES, formatTimeOfDay } from "@/lib/schedule";
import { sendPushToUser } from "@/lib/push";
import { nowInBusinessTz, toDateString } from "@/lib/timezone";
import { CALL_DURATION_MINUTES, VIDEO_SESSION_RATE } from "@/lib/video-session";
import { safeFileName } from "@/lib/storage";
import { parseHabitDetailsFormData } from "@/lib/habits";
import { MEAL_TYPES } from "@/lib/meal-suggestions";
import type {
  BodyMapMarker,
  BusinessSettings,
  Phase,
  RequestStatus,
  ScheduleCadence,
  SessionEntry,
  SessionType,
} from "@/lib/types";

export async function addClient(formData: FormData) {
  const supabase = await createClient();

  const name = String(formData.get("name") ?? "").trim();
  const care_profile_id = String(formData.get("care_profile_id") ?? "");
  const days_per_week = String(formData.get("days_per_week") ?? "");
  const session_mode = String(formData.get("session_mode") ?? "");
  const sessionsAllottedRaw = String(formData.get("sessions_allotted") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();
  const self_led = formData.get("self_led") === "on";

  if (!name || !care_profile_id) {
    throw new Error("Name and care profile are required.");
  }

  const { data, error } = await supabase
    .from("clients")
    .insert({
      name,
      care_profile_id,
      days_per_week: days_per_week ? Number(days_per_week) : null,
      session_mode: session_mode || null,
      sessions_allotted: sessionsAllottedRaw
        ? Number(sessionsAllottedRaw)
        : null,
      notes: notes || null,
      self_led,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  const { error: phaseError } = await supabase
    .from("client_phase_history")
    .insert({
      client_id: data.id,
      cycle_number: 1,
      phase: "1",
      started_on: new Date().toISOString().slice(0, 10),
      planned_weeks: 4,
    });

  if (phaseError) throw new Error(phaseError.message);

  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
  redirect(`/coach/clients/${data.id}`);
}

export async function advancePhase(clientId: string) {
  const supabase = await createClient();

  const current = await getCurrentPhase(supabase, clientId);
  if (!current) throw new Error("This client has no active phase to advance.");

  const today = new Date().toISOString().slice(0, 10);

  const { error: endError } = await supabase
    .from("client_phase_history")
    .update({ ended_on: today })
    .eq("id", current.id);

  if (endError) throw new Error(endError.message);

  const advancingToNewCycle = current.phase === "4";
  const upcoming = nextPhase(current.phase);

  const { error: startError } = await supabase
    .from("client_phase_history")
    .insert({
      client_id: clientId,
      cycle_number: advancingToNewCycle
        ? current.cycle_number + 1
        : current.cycle_number,
      phase: upcoming,
      started_on: today,
      planned_weeks: 4,
    });

  if (startError) throw new Error(startError.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

export async function setClientPhase(clientId: string, phase: Phase) {
  const supabase = await createClient();

  const current = await getCurrentPhase(supabase, clientId);
  if (!current) throw new Error("This client has no active phase to change.");

  if (current.phase === phase) return;

  const today = new Date().toISOString().slice(0, 10);

  const { error: endError } = await supabase
    .from("client_phase_history")
    .update({ ended_on: today })
    .eq("id", current.id);

  if (endError) throw new Error(endError.message);

  const { error: startError } = await supabase
    .from("client_phase_history")
    .insert({
      client_id: clientId,
      cycle_number: current.cycle_number,
      phase,
      started_on: today,
      planned_weeks: 4,
    });

  if (startError) throw new Error(startError.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

export async function setRequestStatus(
  requestId: string,
  clientId: string,
  status: RequestStatus
) {
  const supabase = await createClient();

  const { data: request, error } = await supabase
    .from("requests")
    .update({ status })
    .eq("id", requestId)
    .select(
      "preferred_date, preferred_time, reschedule_from_date, request_type, duration_minutes"
    )
    .single();

  if (error) throw new Error(error.message);

  // A class/workshop interest ping isn't a request for a 1:1 time slot --
  // confirming it just marks it reviewed, never books a session.
  if (status === "confirmed" && request && request.request_type !== "class_interest") {
    // Confirming a reschedule request (one tied to a specific existing
    // session, not a freeform new-time request) closes the loop
    // automatically -- the original date's attendance record is marked
    // rescheduled instead of being left to drift out of sync.
    if (request.reschedule_from_date) {
      const { error: occurrenceError } = await supabase
        .from("session_occurrences")
        .upsert(
          {
            client_id: clientId,
            occurrence_date: request.reschedule_from_date,
            status: "rescheduled",
            rescheduled_to_date: request.preferred_date,
          },
          { onConflict: "client_id,occurrence_date" }
        );
      if (occurrenceError) throw new Error(occurrenceError.message);
    }

    // Confirming used to only flip this status flag with nothing else
    // reflecting it anywhere -- this is what actually puts the confirmed
    // date on the calendar (both the coach's aggregate schedule and the
    // client's own), as a real one-off session rather than a change to
    // their standing recurring weekly time.
    const { error: scheduleError } = await supabase
      .from("session_occurrences")
      .upsert(
        {
          client_id: clientId,
          occurrence_date: request.preferred_date,
          status: "scheduled",
          notes: request.preferred_time
            ? `Confirmed request — ${request.preferred_time}`
            : "Confirmed request",
          is_video_session: request.request_type === "video_session",
          duration_minutes: request.duration_minutes,
        },
        { onConflict: "client_id,occurrence_date" }
      );
    if (scheduleError) throw new Error(scheduleError.message);

    // Confirming a client's own request never told them it went through
    // at all -- she'd only find out by happening to check the app. Same
    // best-effort reasoning as every other notification-after-the-fact:
    // a failed email shouldn't undo an otherwise-successful confirmation.
    try {
      const kindLabel =
        request.request_type === "video_session"
          ? "video session"
          : request.request_type === "checkin_call"
            ? "check-in call"
            : "session";
      const whenText = request.preferred_time
        ? `${request.preferred_date} at ${formatTimeOfDay(request.preferred_time)}`
        : request.preferred_date;

      const [{ data: client }, { data: businessSettings }] = await Promise.all([
        supabase.from("clients").select("name, user_id, language").eq("id", clientId).single(),
        supabase
          .from("business_settings")
          .select("session_address, session_location_notes")
          .eq("id", true)
          .maybeSingle() as unknown as Promise<{
          data: Pick<BusinessSettings, "session_address" | "session_location_notes"> | null;
        }>,
      ]);
      if (client) {
        const email = await clientLoginEmail(client.user_id);
        if (email) {
          await sendSessionBookedEmail(
            email,
            client.name,
            whenText,
            kindLabel,
            client.language,
            businessSettings
              ? { address: businessSettings.session_address, notes: businessSettings.session_location_notes }
              : null
          );
        }
      }
    } catch (emailError) {
      console.error("Failed to send session-confirmed email", emailError);
    }
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
  revalidatePath("/coach/schedule");
  revalidatePath("/client/schedule");
  revalidatePath("/client/dashboard");
}

// A video session request's timeslot is only meant to be confirmed once
// its linked payment balance is actually paid -- this just runs the two
// existing actions together so the coach does it in one motion instead of
// two separate ones that could be done out of order.
export async function confirmVideoSessionRequest(
  requestId: string,
  clientId: string,
  paymentId: string
) {
  await markPaymentPaid(paymentId, clientId);
  await setRequestStatus(requestId, clientId, "confirmed");
}

// Dragging a pending request to a different slot on the schedule grid
// proposes that time instead of just accepting or declining -- the ball
// is back in the client's court to accept it (respondToCounteredRequest,
// client/actions.ts) or send a fresh request.
export async function counterRequest(
  requestId: string,
  clientId: string,
  counteredDate: string,
  counteredTime: string
) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("requests")
    .update({
      status: "countered",
      countered_date: counteredDate,
      countered_time: counteredTime,
    })
    .eq("id", requestId);
  if (error) throw new Error(error.message);

  try {
    const { data: client } = await supabase
      .from("clients")
      .select("name, user_id, language")
      .eq("id", clientId)
      .single();
    if (client) {
      const email = await clientLoginEmail(client.user_id);
      if (email) {
        await sendRequestCounteredEmail(
          email,
          client.name,
          `${counteredDate} at ${formatTimeOfDay(counteredTime)}`,
          client.language
        );
      }
    }
  } catch (emailError) {
    console.error("Failed to send request-countered email", emailError);
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/schedule");
  revalidatePath("/client/schedule");
  revalidatePath("/client/dashboard");
}

// Dragging (tapping-and-dropping) an already-booked session to a
// different slot on the schedule grid moves it. Two modes:
//  - one-time (default): a per-date exception, same mechanism
//    coachCancelSession already uses -- the client's standing recurring
//    time (client_schedules) is left untouched, only this one date moves.
//  - permanent: the client's actual standing weekly time changes. If the
//    original slot came from a client_schedules row, that row itself gets
//    moved (which automatically covers this date too, since it now
//    matches the new day-of-week); otherwise a new recurring row is
//    created starting now.
async function coachRescheduleSessionCore(
  clientId: string,
  fromDate: string,
  fromTime: string,
  toDate: string,
  toTime: string,
  durationMinutes: number,
  permanent = false
) {
  const supabase = await createClient();
  const toDayOfWeek = new Date(`${toDate}T00:00:00Z`).getUTCDay();

  if (permanent) {
    const fromDayOfWeek = new Date(`${fromDate}T00:00:00Z`).getUTCDay();
    const { data: existingSchedule } = await supabase
      .from("client_schedules")
      .select("id")
      .eq("client_id", clientId)
      .eq("day_of_week", fromDayOfWeek)
      .eq("time_of_day", fromTime)
      .eq("active", true)
      .maybeSingle();

    if (existingSchedule) {
      const { error } = await supabase
        .from("client_schedules")
        .update({
          day_of_week: toDayOfWeek,
          time_of_day: toTime,
          duration_minutes: durationMinutes,
        })
        .eq("id", existingSchedule.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase.from("client_schedules").insert({
        client_id: clientId,
        day_of_week: toDayOfWeek,
        time_of_day: toTime,
        duration_minutes: durationMinutes,
      });
      if (error) throw new Error(error.message);
    }
  } else if (fromDate === toDate) {
    const { error } = await supabase.from("session_occurrences").upsert(
      {
        client_id: clientId,
        occurrence_date: toDate,
        status: "scheduled",
        notes: `Confirmed request — ${toTime}`,
        duration_minutes: durationMinutes,
      },
      { onConflict: "client_id,occurrence_date" }
    );
    if (error) throw new Error(error.message);
  } else {
    const { error: fromError } = await supabase.from("session_occurrences").upsert(
      {
        client_id: clientId,
        occurrence_date: fromDate,
        status: "rescheduled",
        rescheduled_to_date: toDate,
      },
      { onConflict: "client_id,occurrence_date" }
    );
    if (fromError) throw new Error(fromError.message);

    const { error: toError } = await supabase.from("session_occurrences").upsert(
      {
        client_id: clientId,
        occurrence_date: toDate,
        status: "scheduled",
        notes: `Confirmed request — ${toTime}`,
        duration_minutes: durationMinutes,
      },
      { onConflict: "client_id,occurrence_date" }
    );
    if (toError) throw new Error(toError.message);
  }

  const whenText = permanent
    ? `every ${DAY_NAMES[toDayOfWeek]} at ${formatTimeOfDay(toTime)}, starting ${toDate}`
    : `${toDate} at ${formatTimeOfDay(toTime)}`;

  try {
    const { data: client } = await supabase
      .from("clients")
      .select("name, user_id, language")
      .eq("id", clientId)
      .single();
    if (client) {
      const email = await clientLoginEmail(client.user_id);
      if (email) {
        await sendSessionRescheduledEmail(email, client.name, fromDate, whenText, client.language);
      }
    }
  } catch (emailError) {
    console.error("Failed to send session-rescheduled email", emailError);
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath(`/coach/clients/${clientId}/schedule`);
  revalidatePath("/coach/schedule");
  revalidatePath("/coach/availability");
  revalidatePath("/client/schedule");
  revalidatePath("/client/dashboard");
}

// "Semi-merged" booking partners (e.g. two friends who always train
// together but are on entirely separate programs) -- true only when the
// partner has a booking at this *exact* date+time, so a coincidental
// unrelated booking never gets swept up. Only checks the regular weekly
// pattern plus one-off confirmed-time bookings, same as the rest of the
// scheduling logic elsewhere in this file.
async function findPartnerScheduleMatch(
  supabase: Awaited<ReturnType<typeof createClient>>,
  partnerId: string,
  date: string,
  time: string
): Promise<{ clientScheduleId: string | null } | null> {
  const norm = (t: string) => t.slice(0, 5);
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();

  const [{ data: schedules }, { data: occurrence }] = await Promise.all([
    supabase
      .from("client_schedules")
      .select("id, time_of_day")
      .eq("client_id", partnerId)
      .eq("active", true)
      .eq("day_of_week", dayOfWeek),
    supabase
      .from("session_occurrences")
      .select("status, notes")
      .eq("client_id", partnerId)
      .eq("occurrence_date", date)
      .maybeSingle(),
  ]);

  const recurringMatch = (schedules ?? []).find((s) => norm(s.time_of_day) === norm(time));
  if (recurringMatch) {
    // An override other than "completed" means this date's already been
    // resolved independently for the partner (they cancelled it
    // themselves, it was already moved, etc) -- leave it alone.
    if (occurrence && occurrence.status !== "completed" && occurrence.status !== "scheduled") {
      return null;
    }
    return { clientScheduleId: recurringMatch.id };
  }

  if (occurrence?.status === "scheduled") {
    const timeMatch = occurrence.notes?.match(/Confirmed request — (\d{2}:\d{2})/);
    if (timeMatch && norm(timeMatch[1]) === norm(time)) {
      return { clientScheduleId: null };
    }
  }

  return null;
}

export async function coachRescheduleSession(
  clientId: string,
  fromDate: string,
  fromTime: string,
  toDate: string,
  toTime: string,
  durationMinutes: number,
  permanent = false
) {
  await coachRescheduleSessionCore(
    clientId,
    fromDate,
    fromTime,
    toDate,
    toTime,
    durationMinutes,
    permanent
  );

  const supabase = await createClient();
  const { data: client } = await supabase
    .from("clients")
    .select("partner_client_id")
    .eq("id", clientId)
    .single();
  if (!client?.partner_client_id) return;

  const match = await findPartnerScheduleMatch(supabase, client.partner_client_id, fromDate, fromTime);
  if (!match) return;

  try {
    await coachRescheduleSessionCore(
      client.partner_client_id,
      fromDate,
      fromTime,
      toDate,
      toTime,
      durationMinutes,
      permanent
    );
  } catch (err) {
    console.error("Failed to mirror reschedule to booking partner", err);
  }
}

function timeToMinutes(t: string): number {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

function timesOverlap(
  aStart: string,
  aDurationMinutes: number,
  bStart: string,
  bDurationMinutes: number
): boolean {
  const aS = timeToMinutes(aStart);
  const bS = timeToMinutes(bStart);
  return aS < bS + bDurationMinutes && bS < aS + aDurationMinutes;
}

// Clicking an open slot on the schedule grid books it directly -- no
// request/accept round trip, since the coach is the one initiating this.
// Mirrors submitRequest's own conflict checks (client/actions.ts) so a
// slot that looks open on the grid can't silently double-book someone.
async function coachBookSessionCore(
  clientId: string,
  date: string,
  time: string,
  requestType: "session" | "checkin_call" | "video_session",
  recurring = false,
  durationMinutesOverride?: number
) {
  const supabase = await createClient();

  let durationMinutes = CALL_DURATION_MINUTES;
  if (requestType === "session") {
    if (recurring && durationMinutesOverride) {
      durationMinutes = durationMinutesOverride === 30 ? 30 : 60;
    } else {
      const { data: mySchedule } = await supabase
        .from("client_schedules")
        .select("duration_minutes")
        .eq("client_id", clientId)
        .eq("active", true)
        .limit(1)
        .maybeSingle();
      durationMinutes = mySchedule?.duration_minutes ?? 60;
    }
  }

  const { data: blockedRows } = await supabase
    .from("coach_blocked_dates")
    .select("start_time, end_time")
    .eq("blocked_date", date);
  for (const b of blockedRows ?? []) {
    if (!b.start_time || !b.end_time) {
      throw new Error("That whole day is blocked off.");
    }
    const blockStart = b.start_time.slice(0, 5);
    const blockDurationMinutes = timeToMinutes(b.end_time.slice(0, 5)) - timeToMinutes(blockStart);
    if (timesOverlap(time, durationMinutes, blockStart, blockDurationMinutes)) {
      throw new Error("That time is blocked off.");
    }
  }

  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const [{ data: recurringSchedules }, { data: dateOccurrences }, { data: heldClientRows }] =
    await Promise.all([
      supabase
        .from("client_schedules")
        .select("client_id, time_of_day, duration_minutes, cadence, anchor_date")
        .eq("day_of_week", dayOfWeek)
        .eq("active", true),
      supabase
        .from("session_occurrences")
        .select("client_id, status, notes, duration_minutes")
        .eq("occurrence_date", date),
      supabase.from("clients").select("id").not("hold_started_at", "is", null),
    ]);

  // A held client's usual slot is just a placeholder, not a real session --
  // she can be overridden and booked over freely. Clients themselves still
  // can't request that same slot (submitRequest, client/actions.ts, has no
  // equivalent exclusion -- deliberately, so self-service stays blocked).
  const heldClientIds = new Set((heldClientRows ?? []).map((c) => c.id));

  const overrideStatusByClient = new Map(
    (dateOccurrences ?? []).map((o) => [o.client_id, o.status])
  );
  const recurringConflict = (recurringSchedules ?? []).some((s) => {
    if (heldClientIds.has(s.client_id)) return false;
    if (!cadenceMatchesWeek(s.anchor_date, s.cadence, date)) return false;
    // Any override for this client on this date (including a same-day
    // reschedule's new "scheduled" time) supersedes their recurring
    // default -- only "completed" leaves the default's own time in play.
    const overrideStatus = overrideStatusByClient.get(s.client_id);
    const overridden = overrideStatus !== undefined && overrideStatus !== "completed";
    return !overridden && timesOverlap(time, durationMinutes, s.time_of_day, s.duration_minutes);
  });
  const oneOffConflict = (dateOccurrences ?? []).some((o) => {
    if (heldClientIds.has(o.client_id)) return false;
    if (o.status !== "scheduled") return false;
    const match = o.notes?.match(/Confirmed request — (\d{2}:\d{2})/);
    if (!match) return false;
    return timesOverlap(time, durationMinutes, match[1], o.duration_minutes);
  });
  if (recurringConflict || oneOffConflict) {
    throw new Error("That time is already booked — pick another slot.");
  }

  // Recurring only makes sense for a standard training session -- video
  // and check-in calls have no representation in client_schedules, so
  // this is always a one-off for those regardless of what was passed in.
  const isRecurring = recurring && requestType === "session";

  if (isRecurring) {
    const { error } = await supabase.from("client_schedules").insert({
      client_id: clientId,
      day_of_week: dayOfWeek,
      time_of_day: time,
      duration_minutes: durationMinutes,
    });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("session_occurrences").upsert(
      {
        client_id: clientId,
        occurrence_date: date,
        status: "scheduled",
        notes: `Confirmed request — ${time}`,
        duration_minutes: durationMinutes,
        is_video_session: requestType === "video_session",
      },
      { onConflict: "client_id,occurrence_date" }
    );
    if (error) throw new Error(error.message);
  }

  // A video session is normally paid up front through the client's own
  // request flow (submitRequest, client/actions.ts) -- booking one
  // directly here still needs that payment record to exist so it shows up
  // correctly in Finances, it's just left unpaid/due rather than gating
  // the booking on payment first, since the coach is creating this herself.
  if (requestType === "video_session") {
    const { error: paymentError } = await supabase.from("payments").insert({
      client_id: clientId,
      description: `Video session — ${date} at ${formatTimeOfDay(time)}`,
      amount: VIDEO_SESSION_RATE,
      due_date: date,
      kind: "session",
    });
    if (paymentError) throw new Error(paymentError.message);
  }

  const kindLabel =
    requestType === "video_session"
      ? "video session"
      : requestType === "checkin_call"
        ? "check-in call"
        : "session";

  const whenText = isRecurring
    ? `every ${DAY_NAMES[dayOfWeek]} at ${formatTimeOfDay(time)}, starting ${date}`
    : `${date} at ${formatTimeOfDay(time)}`;

  try {
    const [{ data: client }, { data: businessSettings }] = await Promise.all([
      supabase.from("clients").select("name, user_id, language").eq("id", clientId).single(),
      supabase
        .from("business_settings")
        .select("session_address, session_location_notes")
        .eq("id", true)
        .maybeSingle() as unknown as Promise<{
        data: Pick<BusinessSettings, "session_address" | "session_location_notes"> | null;
      }>,
    ]);
    if (client) {
      const email = await clientLoginEmail(client.user_id);
      if (email) {
        await sendSessionBookedEmail(
          email,
          client.name,
          whenText,
          kindLabel,
          client.language,
          businessSettings
            ? { address: businessSettings.session_address, notes: businessSettings.session_location_notes }
            : null
        );
      }
    }
  } catch (emailError) {
    console.error("Failed to send session-booked email", emailError);
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath(`/coach/clients/${clientId}/schedule`);
  revalidatePath("/coach/schedule");
  revalidatePath("/coach/availability");
  revalidatePath("/coach/finances");
  revalidatePath("/client/schedule");
  revalidatePath("/client/dashboard");
}

// Clicking an open slot on the schedule grid books it directly -- no
// request/accept round trip, since the coach is the one initiating this.
// A booking partner (two separate clients who always attend together) is
// booked at the exact same date/time/type automatically -- if that
// conflicts with something already on the partner's own calendar, the
// primary booking still goes through and the partner side is just skipped,
// since failing the whole thing over a partner-side conflict would be
// more surprising than helpful.
export async function coachBookSession(
  clientId: string,
  date: string,
  time: string,
  requestType: "session" | "checkin_call" | "video_session",
  recurring = false,
  durationMinutesOverride?: number
) {
  await coachBookSessionCore(clientId, date, time, requestType, recurring, durationMinutesOverride);

  const supabase = await createClient();
  const { data: client } = await supabase
    .from("clients")
    .select("partner_client_id")
    .eq("id", clientId)
    .single();
  if (!client?.partner_client_id) return;

  try {
    await coachBookSessionCore(
      client.partner_client_id,
      date,
      time,
      requestType,
      recurring,
      durationMinutesOverride
    );
  } catch (err) {
    console.error("Failed to mirror booking to booking partner", err);
  }
}

// Records one session against an active comp package (a donated block of
// sessions, optionally followed by a discounted-rate window once the
// client signs on for recurring training -- see 0105_comp_session_packages).
// Closes the package out and restores the client's prior session_rate once
// everything the package promised has been used.
async function applyCompPackageSessionUse(
  supabase: Awaited<ReturnType<typeof createClient>>,
  packageId: string,
  kind: "comp" | "discount"
) {
  const { data: pkg } = await supabase
    .from("comp_session_packages")
    .select("*")
    .eq("id", packageId)
    .maybeSingle();
  if (!pkg) return;

  const comp_sessions_used =
    kind === "comp" ? Math.min(pkg.comp_sessions_used + 1, pkg.comp_sessions_total) : pkg.comp_sessions_used;
  const discount_sessions_used =
    kind === "discount"
      ? Math.min(pkg.discount_sessions_used + 1, pkg.discount_sessions_total)
      : pkg.discount_sessions_used;

  const fullyUsed =
    comp_sessions_used >= pkg.comp_sessions_total &&
    (pkg.discount_sessions_total === 0 ||
      (!!pkg.signed_on_recurring_at && discount_sessions_used >= pkg.discount_sessions_total));

  await supabase
    .from("comp_session_packages")
    .update({
      comp_sessions_used,
      discount_sessions_used,
      completed_at: fullyUsed ? new Date().toISOString() : null,
    })
    .eq("id", packageId);

  if (fullyUsed) {
    await supabase
      .from("clients")
      .update({ session_rate: pkg.previous_session_rate })
      .eq("id", pkg.client_id);
  }
}

// Keeps a logged session's linked payment (sessions.payment_id) in sync
// with its payment_status -- sessions.payment_status is a lightweight
// per-session flag for pay-as-you-go clients (see payment-status.ts),
// which on its own never touched the payments table Finances' income
// totals are built from. Creates a payments row when a session is marked
// paid, updates its amount/date if the session is edited, and removes it
// if payment_status is changed away from paid -- otherwise a session
// flipped back to unpaid would leave a phantom income record behind.
async function syncSessionPayment(
  supabase: Awaited<ReturnType<typeof createClient>>,
  clientId: string,
  date: string,
  paymentStatus: "paid" | "unpaid" | "waived" | null,
  existingPaymentId: string | null,
  formData: FormData
): Promise<string | null> {
  if (paymentStatus === "paid") {
    const amountRaw = String(formData.get("payment_amount") ?? "").trim();
    if (!amountRaw) throw new Error("Enter the amount paid for this session.");
    const amount = Number(amountRaw);

    if (existingPaymentId) {
      const { error } = await supabase
        .from("payments")
        .update({ amount, due_date: date, paid_on: date })
        .eq("id", existingPaymentId);
      if (error) throw new Error(error.message);
      return existingPaymentId;
    }

    const { data, error } = await supabase
      .from("payments")
      .insert({
        client_id: clientId,
        description: `Session — ${date}`,
        amount,
        due_date: date,
        paid_on: date,
        kind: "session",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return data.id;
  }

  if (existingPaymentId) {
    const { error } = await supabase.from("payments").delete().eq("id", existingPaymentId);
    if (error) throw new Error(error.message);
  }
  return null;
}

// Fully replaces one client's version of a day -- either an existing
// template day (target: program_day_id) or a day that exists only for
// this client (target: extra_day_id, see client_extra_program_days) --
// with the exercises just logged or edited. Delete-then-insert rather
// than trying to diff/merge against whatever was there before: simpler,
// and matches "fully replace" rather than a partial patch. Only ever
// touches this one client's client_custom_program_days rows -- the shared
// program_days/program_day_exercises template, and every other client
// assigned to it, are untouched.
type CustomDayTarget = { program_day_id: string } | { extra_day_id: string };

async function syncClientCustomProgramDay(
  supabase: Awaited<ReturnType<typeof createClient>>,
  clientId: string,
  target: CustomDayTarget,
  entries: SessionEntry[]
) {
  let deleteQuery = supabase
    .from("client_custom_program_days")
    .delete()
    .eq("client_id", clientId);
  deleteQuery =
    "program_day_id" in target
      ? deleteQuery.eq("program_day_id", target.program_day_id)
      : deleteQuery.eq("extra_day_id", target.extra_day_id);
  const { error: deleteError } = await deleteQuery;
  if (deleteError) throw new Error(deleteError.message);

  if (entries.length === 0) return;

  const rows = entries.map((e, i) => ({
    client_id: clientId,
    ...target,
    position: i,
    exercise_name: e.exercise,
    exercise_id: e.exercise_id ?? null,
    sets: e.sets || null,
    reps: e.reps || null,
    notes: e.notes || null,
  }));
  const { error: insertError } = await supabase
    .from("client_custom_program_days")
    .insert(rows);
  if (insertError) throw new Error(insertError.message);
}

// Keeps her personal workout library in sync with whatever she just
// logged -- a named freestyle workout is, by definition, one she intends
// to reuse, so there's no separate "save to library" step. Keyed by
// exact name: logging the same name again (for a different client, or a
// tweaked version) refreshes that one entry rather than piling up
// duplicates, since the library is meant to reflect the latest version
// of each named workout, not a history of every time it was run.
async function saveFreestyleWorkoutToLibrary(
  supabase: Awaited<ReturnType<typeof createClient>>,
  name: string,
  entries: SessionEntry[],
  sourceSessionId: string | null
) {
  if (entries.length === 0) return;

  const { data: existing } = await supabase
    .from("coach_workout_templates")
    .select("id")
    .eq("name", name)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("coach_workout_templates")
      .update({ entries, source_session_id: sourceSessionId, updated_at: new Date().toISOString() })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from("coach_workout_templates").insert({
      name,
      entries,
      source_session_id: sourceSessionId,
    });
    if (error) throw new Error(error.message);
  }
}

export async function logSession(clientId: string, formData: FormData) {
  const supabase = await createClient();

  const day_label = String(formData.get("day_label") ?? "").trim();
  const date = String(formData.get("date") ?? "");
  const ratingRaw = String(formData.get("rating") ?? "");
  const day_notes = String(formData.get("day_notes") ?? "").trim();
  const sessionTypeRaw = String(formData.get("session_type") ?? "freestyle");
  const session_type = (
    ["program", "freestyle", "conversation", "recovery", "assessment", "nutritionist"].includes(
      sessionTypeRaw
    )
      ? sessionTypeRaw
      : "freestyle"
  ) as SessionType;
  // Only freestyle sessions can be named, and only a name makes it
  // repeatable on the client's My Workouts page.
  const workout_name =
    session_type === "freestyle"
      ? String(formData.get("workout_name") ?? "").trim() || null
      : null;
  const bodyMapRaw = String(formData.get("body_map") ?? "");
  let body_map: BodyMapMarker[] | null = null;
  if (bodyMapRaw) {
    try {
      const parsed = JSON.parse(bodyMapRaw);
      if (Array.isArray(parsed) && parsed.length > 0) body_map = parsed;
    } catch {
      // ignore malformed body map JSON rather than blocking the session save
    }
  }

  const exercises = formData.getAll("exercise") as string[];
  const sets = formData.getAll("sets") as string[];
  const reps = formData.getAll("reps") as string[];
  const weights = formData.getAll("weight") as string[];
  const exerciseNotes = formData.getAll("exercise_notes") as string[];
  const exerciseIds = formData.getAll("exercise_id") as string[];
  const files = formData.getAll("file");

  const entries: SessionEntry[] = (
    await Promise.all(
      exercises.map(async (exercise, i) => {
        const trimmed = exercise?.trim() ?? "";
        if (!trimmed) return null;

        let media_path: string | null = null;
        const file = files[i];
        if (file instanceof File && file.size > 0) {
          const path = `${clientId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
          const { error: uploadError } = await supabase.storage
            .from("form-checks")
            .upload(path, file, { contentType: file.type });
          if (uploadError) throw new Error(uploadError.message);
          media_path = path;
        }

        const entry: SessionEntry = {
          exercise: trimmed,
          sets: sets[i] ?? "",
          reps: reps[i] ?? "",
          weight: weights[i] ?? "",
        };
        if (media_path) entry.media_path = media_path;
        const noteTrimmed = exerciseNotes[i]?.trim();
        if (noteTrimmed) entry.notes = noteTrimmed;
        // Set when she picked a suggestion from the exercise library while
        // typing -- lets the client see that movement's description/demo
        // later, in a freestyle session same as a program one.
        const exerciseId = exerciseIds[i]?.trim();
        if (exerciseId) entry.exercise_id = exerciseId;
        return entry;
      })
    )
  ).filter((e): e is SessionEntry => e !== null);

  if (!day_label || !date) {
    throw new Error("Day label and date are required.");
  }

  const paymentStatusRaw = String(formData.get("payment_status") ?? "");
  const payment_status = (
    ["paid", "unpaid", "waived"].includes(paymentStatusRaw) ? paymentStatusRaw : null
  ) as "paid" | "unpaid" | "waived" | null;

  // A comp-package session always logs as waived regardless of whatever
  // the payment dropdown happened to say -- a comp session is free by
  // definition, so this can't be left to a separate, forgettable field.
  const compPackageId = String(formData.get("comp_package_id") ?? "").trim();
  const compPackageUseRaw = String(formData.get("comp_package_use") ?? "");
  const compPackageUse =
    compPackageUseRaw === "comp" || compPackageUseRaw === "discount"
      ? compPackageUseRaw
      : null;
  const effectivePaymentStatus = compPackageUse === "comp" ? "waived" : payment_status;

  // Defaults to coached (checkbox is checked unless she unchecks it) --
  // she's normally logging a session she actually ran; unchecking it is
  // for the case of recording something a client told her they did on
  // their own.
  const coached = formData.get("coached") === "on";

  const paymentId = await syncSessionPayment(
    supabase,
    clientId,
    date,
    effectivePaymentStatus,
    null,
    formData
  );

  const { data: insertedSession, error } = await supabase
    .from("sessions")
    .insert({
      client_id: clientId,
      day_label,
      date,
      entries,
      rating: ratingRaw ? Number(ratingRaw) : null,
      day_notes: day_notes || null,
      logged_by: "coach",
      session_type,
      workout_name,
      body_map,
      payment_status: effectivePaymentStatus,
      payment_id: paymentId,
      nutrition_details: parseNutritionDetails(formData, session_type),
      coached,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  // A logged session means that date's occurrence was attended -- record
  // it as completed (overwriting any prior status for that date, since an
  // actual logged session is the strongest signal available).
  await supabase.from("session_occurrences").upsert(
    { client_id: clientId, occurrence_date: date, status: "completed" },
    { onConflict: "client_id,occurrence_date" }
  );

  if (compPackageId && compPackageUse) {
    await applyCompPackageSessionUse(supabase, compPackageId, compPackageUse);
  }

  if (workout_name) {
    try {
      await saveFreestyleWorkoutToLibrary(supabase, workout_name, entries, insertedSession.id);
    } catch (libraryError) {
      console.error("Failed to save workout to library", libraryError);
    }
  }

  // "Add this to their program" (freestyle) or "make this permanent"
  // (an edited program day) -- either way, fully replaces this client's
  // version of that one program day with what was just logged.
  const addToProgramDayId = String(formData.get("add_to_program_day_id") ?? "").trim();
  const makePermanent = formData.get("make_permanent") === "on";
  const permanentProgramDayId = String(formData.get("permanent_program_day_id") ?? "").trim();
  const targetProgramDayId =
    addToProgramDayId || (makePermanent ? permanentProgramDayId : "");
  if (targetProgramDayId) {
    await syncClientCustomProgramDay(
      supabase,
      clientId,
      { program_day_id: targetProgramDayId },
      entries
    );
  }

  // Quick wellness pulse-check and priority note, both optional -- offered
  // right on the Log Session form so she isn't sent to a separate page to
  // capture how the client's doing before diving into the workout. These
  // are secondary to the session itself, so a failure here doesn't block
  // the save that already went through.
  const checkin_sleep = String(formData.get("checkin_sleep") ?? "").trim();
  const checkin_water = String(formData.get("checkin_water") ?? "").trim();
  const checkin_food = String(formData.get("checkin_food") ?? "").trim();
  const checkin_energy = String(formData.get("checkin_energy") ?? "").trim();
  const checkin_mood = String(formData.get("checkin_mood") ?? "").trim();
  const checkin_notes = String(formData.get("checkin_notes") ?? "").trim();
  if (checkin_sleep || checkin_water || checkin_food || checkin_energy || checkin_mood || checkin_notes) {
    try {
      const { error: checkinError } = await supabase.from("checkins").insert({
        client_id: clientId,
        date,
        sleep: checkin_sleep || null,
        water: checkin_water || null,
        food: checkin_food || null,
        energy: checkin_energy || null,
        mood: checkin_mood || null,
        notes: checkin_notes || null,
        logged_by: "coach",
      });
      if (checkinError) throw checkinError;
    } catch (checkinError) {
      console.error("Failed to save session check-in", checkinError);
    }
  }

  const priorityNote = String(formData.get("priority_note") ?? "").trim();
  if (priorityNote) {
    try {
      const { error: noteError } = await supabase
        .from("client_notes")
        .insert({ client_id: clientId, note: priorityNote, priority: true });
      if (noteError) throw noteError;
    } catch (noteError) {
      console.error("Failed to save priority note", noteError);
    }
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/finances");
  redirect(`/coach/clients/${clientId}?tab=log`);
}

// Corrects a session she already logged -- a misclick on the wrong day,
// exercise, date, etc. Only ever reached for sessions she logged herself
// (the edit link is hidden on client-logged entries), so this doesn't need
// to worry about preserving the richer per-entry fields
// (substitute_exercise_id, prescribed_exercise, entry notes) that only
// exist on entries a client logs from their own program page.
export async function updateSession(
  clientId: string,
  sessionId: string,
  formData: FormData
) {
  const supabase = await createClient();

  const day_label = String(formData.get("day_label") ?? "").trim();
  const date = String(formData.get("date") ?? "");
  const ratingRaw = String(formData.get("rating") ?? "");
  const day_notes = String(formData.get("day_notes") ?? "").trim();
  const sessionTypeRaw = String(formData.get("session_type") ?? "freestyle");
  const session_type = (
    ["program", "freestyle", "conversation", "recovery", "assessment", "nutritionist"].includes(
      sessionTypeRaw
    )
      ? sessionTypeRaw
      : "freestyle"
  ) as SessionType;
  const workout_name =
    session_type === "freestyle"
      ? String(formData.get("workout_name") ?? "").trim() || null
      : null;
  const bodyMapRaw = String(formData.get("body_map") ?? "");
  let body_map: BodyMapMarker[] | null = null;
  if (bodyMapRaw) {
    try {
      const parsed = JSON.parse(bodyMapRaw);
      if (Array.isArray(parsed) && parsed.length > 0) body_map = parsed;
    } catch {
      // ignore malformed body map JSON rather than blocking the save
    }
  }

  const exercises = formData.getAll("exercise") as string[];
  const sets = formData.getAll("sets") as string[];
  const reps = formData.getAll("reps") as string[];
  const weights = formData.getAll("weight") as string[];
  const exerciseNotes = formData.getAll("exercise_notes") as string[];
  const exerciseIds = formData.getAll("exercise_id") as string[];
  const files = formData.getAll("file");
  const existingMediaPaths = formData.getAll("existing_media_path") as string[];

  const entries: SessionEntry[] = (
    await Promise.all(
      exercises.map(async (exercise, i) => {
        const trimmed = exercise?.trim() ?? "";
        if (!trimmed) return null;

        let media_path: string | null = existingMediaPaths[i] || null;
        const file = files[i];
        if (file instanceof File && file.size > 0) {
          const path = `${clientId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
          const { error: uploadError } = await supabase.storage
            .from("form-checks")
            .upload(path, file, { contentType: file.type });
          if (uploadError) throw new Error(uploadError.message);
          media_path = path;
        }

        const entry: SessionEntry = {
          exercise: trimmed,
          sets: sets[i] ?? "",
          reps: reps[i] ?? "",
          weight: weights[i] ?? "",
        };
        if (media_path) entry.media_path = media_path;
        const noteTrimmed = exerciseNotes[i]?.trim();
        if (noteTrimmed) entry.notes = noteTrimmed;
        const exerciseId = exerciseIds[i]?.trim();
        if (exerciseId) entry.exercise_id = exerciseId;
        return entry;
      })
    )
  ).filter((e): e is SessionEntry => e !== null);

  if (!day_label || !date) {
    throw new Error("Day label and date are required.");
  }

  const paymentStatusRaw = String(formData.get("payment_status") ?? "");
  const payment_status = (
    ["paid", "unpaid", "waived"].includes(paymentStatusRaw) ? paymentStatusRaw : null
  ) as "paid" | "unpaid" | "waived" | null;

  const coached = formData.get("coached") === "on";

  const { data: existingSessionRow } = await supabase
    .from("sessions")
    .select("payment_id")
    .eq("id", sessionId)
    .eq("client_id", clientId)
    .single();

  const paymentId = await syncSessionPayment(
    supabase,
    clientId,
    date,
    payment_status,
    existingSessionRow?.payment_id ?? null,
    formData
  );

  const { error } = await supabase
    .from("sessions")
    .update({
      day_label,
      date,
      entries,
      rating: ratingRaw ? Number(ratingRaw) : null,
      day_notes: day_notes || null,
      session_type,
      workout_name,
      body_map,
      payment_status,
      payment_id: paymentId,
      nutrition_details: parseNutritionDetails(formData, session_type),
      coached,
    })
    .eq("id", sessionId)
    .eq("client_id", clientId);

  if (error) throw new Error(error.message);

  // Same as logSession -- the (possibly changed) date counts as attended.
  await supabase.from("session_occurrences").upsert(
    { client_id: clientId, occurrence_date: date, status: "completed" },
    { onConflict: "client_id,occurrence_date" }
  );

  if (workout_name) {
    try {
      await saveFreestyleWorkoutToLibrary(supabase, workout_name, entries, sessionId);
    } catch (libraryError) {
      console.error("Failed to save workout to library", libraryError);
    }
  }

  // Same as logSession -- "add to program" or "make permanent" on the
  // edit form fully replaces this client's version of that program day.
  const addToProgramDayId = String(formData.get("add_to_program_day_id") ?? "").trim();
  const makePermanent = formData.get("make_permanent") === "on";
  const permanentProgramDayId = String(formData.get("permanent_program_day_id") ?? "").trim();
  const targetProgramDayId =
    addToProgramDayId || (makePermanent ? permanentProgramDayId : "");
  if (targetProgramDayId) {
    await syncClientCustomProgramDay(
      supabase,
      clientId,
      { program_day_id: targetProgramDayId },
      entries
    );
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/finances");
  redirect(`/coach/clients/${clientId}?tab=log`);
}

// Cleans up a mis-logged entry -- e.g. a client using the prescribed-day
// log form for something that was actually out-of-session activity. The
// clientId check is just defense against a stale/tampered id from an old
// page load, not a real cross-client risk (this is coach-only already).
export async function deleteLoggedSession(clientId: string, sessionId: string) {
  const supabase = await createClient();

  // Deleting a session that was marked paid shouldn't leave its income
  // record behind with nothing visible pointing to it -- clean up the
  // linked payment (if any) first, same as switching payment_status away
  // from "paid" does in syncSessionPayment.
  const { data: existing } = await supabase
    .from("sessions")
    .select("payment_id")
    .eq("id", sessionId)
    .eq("client_id", clientId)
    .maybeSingle();
  if (existing?.payment_id) {
    await supabase.from("payments").delete().eq("id", existing.payment_id);
  }

  const { error } = await supabase
    .from("sessions")
    .delete()
    .eq("id", sessionId)
    .eq("client_id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/finances");
}

export async function deleteMeasurement(clientId: string, measurementId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("measurements")
    .delete()
    .eq("id", measurementId)
    .eq("client_id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Lets the coach log an out-of-session activity on a client's behalf --
// e.g. re-recording something they mistakenly logged as a prescribed
// session, or something they mentioned in person, without needing the
// client to do it themselves.
export async function addActivityAsCoach(clientId: string, formData: FormData) {
  const supabase = await createClient();

  const date = String(formData.get("date") ?? "");
  const type = String(formData.get("type") ?? "").trim();
  const duration = String(formData.get("duration") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!date || !type) throw new Error("Date and type are required.");

  let photoPath: string | null = null;
  const photo = formData.get("photo");
  if (photo instanceof File && photo.size > 0) {
    const path = `${clientId}/activity-${crypto.randomUUID()}-${safeFileName(photo.name)}`;
    const { error: uploadError } = await supabase.storage
      .from("form-checks")
      .upload(path, photo, { contentType: photo.type });
    if (uploadError) throw new Error(uploadError.message);
    photoPath = path;
  }

  // Optional -- lets a structured activity (a class with real exercises,
  // say) carry enough to later become a program day. Most activities
  // leave this empty.
  const exercises = formData.getAll("exercise") as string[];
  const sets = formData.getAll("sets") as string[];
  const reps = formData.getAll("reps") as string[];
  const exerciseIds = formData.getAll("exercise_id") as string[];
  const entries: SessionEntry[] = exercises
    .map((exercise, i) => {
      const entry: SessionEntry = {
        exercise: exercise?.trim() ?? "",
        sets: sets[i]?.trim() ?? "",
        reps: reps[i]?.trim() ?? "",
        weight: "",
      };
      const exerciseId = exerciseIds[i]?.trim();
      if (exerciseId) entry.exercise_id = exerciseId;
      return entry;
    })
    .filter((e) => e.exercise);

  const { error } = await supabase.from("activities").insert({
    client_id: clientId,
    date,
    type,
    duration: duration || null,
    notes: notes || null,
    logged_by: "coach",
    photo_path: photoPath,
    entries,
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Private planning notes on a logged workout or activity -- never exposed
// to the client (every client-facing query explicitly omits this column;
// see migration 0083). Meant for things like "favored the left knee,
// check in on that" or "skipped the accessory work again" that shape the
// next session without going in the client-visible notes.
export async function setLogEntryCoachNotes(
  clientId: string,
  entryKind: "session" | "activity",
  entryId: string,
  formData: FormData
) {
  const supabase = await createClient();
  const coach_notes = String(formData.get("coach_notes") ?? "").trim() || null;

  const table = entryKind === "session" ? "sessions" : "activities";
  const { error } = await supabase
    .from(table)
    .update({ coach_notes })
    .eq("id", entryId)
    .eq("client_id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Client-visible reply (emoji and/or text) on something a client did on
// their own between sessions -- a logged activity or nutrition entry.
// Deliberately excludes sessions (coached or solo-but-logged-by-her):
// she doesn't need to reply to a session she herself just logged.
// Separate table rather than another column, since a single item could
// otherwise carry both a private coach note and a public reply with
// different audiences. One reply per item (upsertable); saving with
// both fields empty deletes it.
export async function setItemReply(
  clientId: string,
  itemType: "activity" | "nutrition",
  itemId: string,
  emoji: string | null,
  note: string | null
) {
  const supabase = await createClient();
  const trimmedNote = note?.trim() || null;
  const trimmedEmoji = emoji?.trim() || null;

  if (!trimmedEmoji && !trimmedNote) {
    const { error } = await supabase
      .from("coach_item_replies")
      .delete()
      .eq("item_type", itemType)
      .eq("item_id", itemId);
    if (error) throw new Error(error.message);
    revalidatePath(`/coach/clients/${clientId}`);
    return;
  }

  const { error } = await supabase.from("coach_item_replies").upsert(
    {
      item_type: itemType,
      item_id: itemId,
      client_id: clientId,
      emoji: trimmedEmoji,
      note: trimmedNote,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "item_type,item_id" }
  );
  if (error) throw new Error(error.message);

  try {
    const { data: client } = await supabase
      .from("clients")
      .select("user_id")
      .eq("id", clientId)
      .single();
    if (client?.user_id) {
      const label = itemType === "nutrition" ? "nutrition log" : "workout";
      await sendPushToUser(createAdminClient(), client.user_id, {
        title: `Mickey replied ${trimmedEmoji ?? ""}`.trim(),
        body: trimmedNote || `Left a reply on your ${label}`,
        url: itemType === "nutrition" ? "/client/nutrition" : "/client/history",
      });
    }
  } catch (pushError) {
    console.error("Failed to send reply push", pushError);
  }

  revalidatePath(`/coach/clients/${clientId}`);
}

// A manual, one-off "go track something" push to a single client --
// unlike the automated inactivity nudge, this always goes through
// regardless of their own notify_tracking_reminders preference, since
// it's a personal message from the coach rather than the kind of
// automated nudge that preference exists to let them turn off.
export async function sendTrackingNudge(clientId: string, formData: FormData) {
  const supabase = await createClient();
  const message = String(formData.get("message") ?? "").trim();

  const { data: client } = await supabase
    .from("clients")
    .select("user_id")
    .eq("id", clientId)
    .single();
  if (!client?.user_id) throw new Error("This client has no login linked.");

  await sendPushToUser(createAdminClient(), client.user_id, {
    title: "Mickey says...",
    body: message || "Time to log something — habits, nutrition, a check-in, whatever's due.",
    url: "/client/dashboard",
  });
}

// Per-client edits to a prescribed exercise (swap it, change sets/reps, or
// drop it entirely) without touching the shared care-profile template
// everyone else on that track follows. One row per client + exercise slot
// (client_program_overrides_client_slot_unique), so this is always an
// upsert -- re-saving with everything blank/unchecked clears the override
// back to the prescribed default.
export async function setClientProgramOverride(
  clientId: string,
  formData: FormData
) {
  const supabase = await createClient();

  const program_day_exercise_id = String(
    formData.get("program_day_exercise_id") ?? ""
  );
  if (!program_day_exercise_id) throw new Error("Missing exercise.");

  const substitute_exercise_id =
    String(formData.get("substitute_exercise_id") ?? "").trim() || null;
  const sets_override = String(formData.get("sets_override") ?? "").trim() || null;
  const reps_override = String(formData.get("reps_override") ?? "").trim() || null;
  const tempo_override = String(formData.get("tempo_override") ?? "").trim() || null;
  const removed = formData.get("removed") === "on";

  const { error } = await supabase.from("client_program_overrides").upsert(
    {
      client_id: clientId,
      program_day_exercise_id,
      substitute_exercise_id,
      sets_override,
      reps_override,
      tempo_override,
      removed,
      edited_by: "coach",
      active: true,
    },
    { onConflict: "client_id,program_day_exercise_id" }
  );

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath(`/coach/clients/${clientId}/log-session`);
}

// Persists a full drag-and-drop reorder of one client's program day --
// called directly from the client-side drag component (not a <form>), so
// this takes the new order as a plain array rather than FormData. Every
// exercise in the day gets an explicit position_override (its index in
// the new order), which is simpler and less error-prone than trying to
// diff against whatever positions were previously set.
export async function reorderClientProgramDay(
  clientId: string,
  pdeIdsInOrder: string[]
) {
  const supabase = await createClient();

  const rows = pdeIdsInOrder.map((program_day_exercise_id, index) => ({
    client_id: clientId,
    program_day_exercise_id,
    position_override: index,
    edited_by: "coach" as const,
  }));

  const { error } = await supabase
    .from("client_program_overrides")
    .upsert(rows, { onConflict: "client_id,program_day_exercise_id" });

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath(`/coach/clients/${clientId}/log-session`);
}

// Switches a client's version of a program day into a fully custom one --
// seeded from the CURRENT effective exercise list (template + whatever
// swaps/sets/reps/removals she'd already set via overrides), so turning
// on free-form add/remove editing doesn't silently discard edits already
// made the other way. From here, setClientCustomProgramDay below is what
// actually adds/removes/edits rows; clearClientCustomProgramDay reverts.
export async function promoteDayToCustom(clientId: string, programDayId: string) {
  const supabase = await createClient();

  const { data: day } = await supabase
    .from("program_days")
    .select(
      "program_day_exercises(id, position, sets, reps, exercise_id, exercises(name))"
    )
    .eq("id", programDayId)
    .single();

  if (!day) throw new Error("Program day not found.");

  const { data: overrides } = await supabase
    .from("client_program_overrides")
    .select(
      "program_day_exercise_id, substitute_exercise_id, sets_override, reps_override, removed, position_override"
    )
    .eq("client_id", clientId)
    .eq("active", true);

  const overrideByPdeId = new Map(
    (overrides ?? []).map((o) => [o.program_day_exercise_id, o])
  );

  const substituteIds = [...overrideByPdeId.values()]
    .map((o) => o.substitute_exercise_id)
    .filter((v): v is string => !!v);
  const { data: subs } = substituteIds.length
    ? await supabase.from("exercises").select("id, name").in("id", substituteIds)
    : { data: [] as { id: string; name: string }[] };
  const subNameById = new Map((subs ?? []).map((s) => [s.id, s.name]));

  type Pde = {
    id: string;
    position: number;
    sets: string | null;
    reps: string | null;
    exercise_id: string;
    exercises: { name: string } | null;
  };
  const pdes = ((day.program_day_exercises ?? []) as unknown as Pde[])
    .filter((pde) => !overrideByPdeId.get(pde.id)?.removed)
    .sort(
      (a, b) =>
        (overrideByPdeId.get(a.id)?.position_override ?? a.position) -
        (overrideByPdeId.get(b.id)?.position_override ?? b.position)
    );

  const entries: SessionEntry[] = pdes.map((pde) => {
    const override = overrideByPdeId.get(pde.id);
    const substituteId = override?.substitute_exercise_id ?? null;
    const name = substituteId
      ? subNameById.get(substituteId) ?? pde.exercises?.name ?? ""
      : pde.exercises?.name ?? "";
    return {
      exercise: name,
      sets: override?.sets_override || pde.sets || "",
      reps: override?.reps_override || pde.reps || "",
      weight: "",
      exercise_id: substituteId ?? pde.exercise_id ?? undefined,
    };
  });

  await syncClientCustomProgramDay(supabase, clientId, { program_day_id: programDayId }, entries);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Free-form editor for a day already switched to custom (promoteDayToCustom)
// -- unlike client_program_overrides, this isn't limited to swapping/
// adjusting exercises that already exist in the shared template; any
// number of rows, any exercises, fully replacing this client's version of
// the day each time it's saved.
export async function setClientCustomProgramDay(
  clientId: string,
  target: { programDayId: string } | { extraDayId: string },
  formData: FormData
) {
  const supabase = await createClient();

  const exercises = formData.getAll("exercise") as string[];
  const sets = formData.getAll("sets") as string[];
  const reps = formData.getAll("reps") as string[];
  const exerciseIds = formData.getAll("exercise_id") as string[];
  const notes = formData.getAll("notes") as string[];

  const entries: SessionEntry[] = exercises
    .map((exercise, i) => ({
      exercise: exercise?.trim() ?? "",
      sets: sets[i]?.trim() ?? "",
      reps: reps[i]?.trim() ?? "",
      weight: "",
      exercise_id: exerciseIds[i] || undefined,
      notes: notes[i]?.trim() || undefined,
    }))
    .filter((e) => e.exercise);

  const syncTarget: CustomDayTarget =
    "programDayId" in target
      ? { program_day_id: target.programDayId }
      : { extra_day_id: target.extraDayId };
  await syncClientCustomProgramDay(supabase, clientId, syncTarget, entries);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Reverts a client's day back to the shared track template (plus any
// client_program_overrides still on record for it) -- for a temporary
// restructure that's done its job, or one that was started by mistake.
export async function clearClientCustomProgramDay(clientId: string, programDayId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("client_custom_program_days")
    .delete()
    .eq("client_id", clientId)
    .eq("program_day_id", programDayId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Pulls a freestyle day she's already logged for this client straight
// into their program -- the exercises from that session fully replace
// this client's version of the day, same "promote to custom" mechanism
// as "Add to program"/"make permanent" on the log form, just sourced from
// a past session instead of one being logged right now.
export async function setProgramDayFromSession(
  clientId: string,
  target: { programDayId: string } | { extraDayId: string },
  sourceSessionId: string
) {
  const supabase = await createClient();

  const { data: source } = await supabase
    .from("sessions")
    .select("entries")
    .eq("id", sourceSessionId)
    .eq("client_id", clientId)
    .eq("session_type", "freestyle")
    .maybeSingle();

  if (!source) throw new Error("That workout couldn't be found.");

  const syncTarget: CustomDayTarget =
    "programDayId" in target
      ? { program_day_id: target.programDayId }
      : { extra_day_id: target.extraDayId };
  await syncClientCustomProgramDay(supabase, clientId, syncTarget, source.entries as SessionEntry[]);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Turns a logged activity (most often a class) into a program day -- only
// possible when it was logged with exercise/sets/reps entries (see
// activities.entries). "new" creates a day for it (auto-labeled from the
// activity's type); otherwise fully replaces an existing day, same as
// setProgramDayFromSession.
export async function setProgramDayFromActivity(
  clientId: string,
  target: { programDayId: string } | { extraDayId: string } | { newDayPhase: string },
  activityId: string
) {
  const supabase = await createClient();

  const { data: activity } = await supabase
    .from("activities")
    .select("entries, type")
    .eq("id", activityId)
    .eq("client_id", clientId)
    .maybeSingle();

  if (!activity) throw new Error("That activity couldn't be found.");
  const entries = (activity.entries ?? []) as SessionEntry[];
  if (entries.length === 0) {
    throw new Error("This activity has no exercises logged to add to the program.");
  }

  let syncTarget: CustomDayTarget;
  if ("programDayId" in target) {
    syncTarget = { program_day_id: target.programDayId };
  } else if ("extraDayId" in target) {
    syncTarget = { extra_day_id: target.extraDayId };
  } else {
    const labelFormData = new FormData();
    labelFormData.set("day_label", activity.type || "Class");
    const newDayId = await addExtraProgramDay(clientId, target.newDayPhase, labelFormData);
    syncTarget = { extra_day_id: newDayId };
  }

  await syncClientCustomProgramDay(supabase, clientId, syncTarget, entries);

  revalidatePath(`/coach/clients/${clientId}`);
}

// The "use a recent logged workout" picker on a day card offers both
// freestyle sessions and structured activities in one dropdown -- this
// dispatches to whichever source the picked option names. sourceKey is
// "session:<id>" or "activity:<id>".
export async function setProgramDayFromLoggedWorkout(
  clientId: string,
  target: { programDayId: string } | { extraDayId: string },
  sourceKey: string
) {
  const [source, sourceId] = sourceKey.split(":");
  if (!source || !sourceId) throw new Error("No workout selected.");

  if (source === "activity") {
    await setProgramDayFromActivity(clientId, target, sourceId);
  } else {
    await setProgramDayFromSession(clientId, target, sourceId);
  }
}

// Hides a prescribed day for this client only -- e.g. she's only training
// 2x/week with them right now, not the track's usual 3. Doesn't touch
// program_days (the shared template) or any other client assigned to it;
// reversible any time via unhideProgramDayForClient.
export async function hideProgramDayForClient(clientId: string, programDayId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("client_hidden_program_days")
    .upsert(
      { client_id: clientId, program_day_id: programDayId },
      { onConflict: "client_id,program_day_id" }
    );
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

export async function unhideProgramDayForClient(clientId: string, programDayId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("client_hidden_program_days")
    .delete()
    .eq("client_id", clientId)
    .eq("program_day_id", programDayId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Adds a day that exists only for this client -- not part of the shared
// track template, so nobody else assigned to the same care profile sees
// it. day_number continues on from whatever days (template + already
// added) exist for this client in this phase, so it reads as "Day 4",
// "Day 5", etc. alongside the prescribed ones.
export async function addExtraProgramDay(
  clientId: string,
  phase: string,
  formData: FormData
) {
  const day_label = String(formData.get("day_label") ?? "").trim();
  if (!day_label) throw new Error("Day label is required.");

  const supabase = await createClient();

  const { data: client } = await supabase
    .from("clients")
    .select("care_profile_id")
    .eq("id", clientId)
    .single();

  const [{ data: templateDays }, { data: extraDays }] = await Promise.all([
    client?.care_profile_id
      ? supabase
          .from("program_days")
          .select("day_number")
          .eq("care_profile_id", client.care_profile_id)
          .eq("phase", phase)
      : Promise.resolve({ data: [] as { day_number: number }[] }),
    supabase
      .from("client_extra_program_days")
      .select("day_number")
      .eq("client_id", clientId)
      .eq("phase", phase),
  ]);

  const highestDayNumber = Math.max(
    0,
    ...(templateDays ?? []).map((d) => d.day_number),
    ...(extraDays ?? []).map((d) => d.day_number)
  );

  const { data: newDay, error } = await supabase
    .from("client_extra_program_days")
    .insert({
      client_id: clientId,
      phase,
      day_number: highestDayNumber + 1,
      day_label,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  return newDay.id as string;
}

// Removes a day that only existed for this client -- cascades to delete
// its exercises (client_custom_program_days rows keyed by extra_day_id).
// Never touches a prescribed template day; use hideProgramDayForClient
// for that instead.
export async function removeExtraProgramDay(clientId: string, extraDayId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("client_extra_program_days")
    .delete()
    .eq("client_id", clientId)
    .eq("id", extraDayId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

export async function logSessionOccurrence(
  clientId: string,
  formData: FormData
) {
  const supabase = await createClient();

  const occurrence_date = String(formData.get("occurrence_date") ?? "");
  const status = String(formData.get("status") ?? "");
  const client_schedule_id = String(formData.get("client_schedule_id") ?? "") || null;
  const rescheduled_to_date = String(formData.get("rescheduled_to_date") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  if (!occurrence_date || !status) {
    throw new Error("Date and status are required.");
  }
  if (!["completed", "rescheduled", "cancelled", "late_cancelled"].includes(status)) {
    throw new Error("Invalid status.");
  }

  const { data: occurrence, error } = await supabase
    .from("session_occurrences")
    .upsert(
      {
        client_id: clientId,
        client_schedule_id,
        occurrence_date,
        status,
        rescheduled_to_date,
        notes,
      },
      { onConflict: "client_id,occurrence_date" }
    )
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  // Retroactively recording that a late-cancellation fee was already
  // collected outside the app (cash, Venmo, at the time) -- a plain
  // "already paid" payment row, not the pending-due one the client's own
  // in-app cancellation would create. Deliberately doesn't touch
  // late_cancel_free_remaining: a manual entry like this is the coach
  // directly saying a fee applies, not the automatic free-allotment check.
  const feeCharged = formData.get("fee_charged") === "on";
  if (feeCharged) {
    const feeAmountRaw = String(formData.get("fee_amount") ?? "").trim();
    const feePaidOn = String(formData.get("fee_paid_on") ?? "").trim() || occurrence_date;
    if (!feeAmountRaw) throw new Error("Fee amount is required.");
    const { error: feeError } = await supabase.from("payments").insert({
      client_id: clientId,
      description: "Late cancellation fee",
      amount: Number(feeAmountRaw),
      due_date: occurrence_date,
      paid_on: feePaidOn,
      kind: "late_cancellation_fee",
      session_occurrence_id: occurrence.id,
    });
    if (feeError) throw new Error(feeError.message);
  }

  revalidatePath(`/coach/clients/${clientId}`);
}

const MEASUREMENT_FIELDS = [
  "weight",
  "neck",
  "chest",
  "waist",
  "hips",
  "thigh_l",
  "thigh_r",
  "bicep_l",
  "bicep_r",
] as const;

export async function logMeasurementAsCoach(
  clientId: string,
  formData: FormData
) {
  const supabase = await createClient();

  const date = String(formData.get("date") ?? "");
  if (!date) throw new Error("Date is required.");

  const values: Record<string, number | null> = {};
  for (const field of MEASUREMENT_FIELDS) {
    const raw = String(formData.get(field) ?? "").trim();
    values[field] = raw ? Number(raw) : null;
  }
  const notes = String(formData.get("notes") ?? "").trim();

  const { error } = await supabase.from("measurements").insert({
    client_id: clientId,
    date,
    ...values,
    notes: notes || null,
    logged_by: "coach",
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  redirect(`/coach/clients/${clientId}?tab=measurements`);
}

export async function logCheckinAsCoach(clientId: string, formData: FormData) {
  const supabase = await createClient();

  const date = String(formData.get("date") ?? "");
  const sleep = String(formData.get("sleep") ?? "").trim();
  const water = String(formData.get("water") ?? "").trim();
  const food = String(formData.get("food") ?? "").trim();
  const energy = String(formData.get("energy") ?? "").trim();
  const mood = String(formData.get("mood") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!date) throw new Error("Date is required.");

  const { error } = await supabase.from("checkins").insert({
    client_id: clientId,
    date,
    sleep: sleep || null,
    water: water || null,
    food: food || null,
    energy: energy || null,
    mood: mood || null,
    notes: notes || null,
    logged_by: "coach",
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  redirect(`/coach/clients/${clientId}?tab=checkins`);
}

// The periodic in-depth check-in: measurements, the service_checkins
// conversation (satisfaction, what's working, what they want to change,
// testimonial consent), and the next 4 weeks' goals -- all logged
// together instead of as three separate, disconnected forms. Each
// section only writes a row if it actually has something in it, so
// using this just to update goals (with no new measurement that day)
// doesn't leave a blank measurements row behind.
export async function submitCheckin(clientId: string, formData: FormData) {
  const supabase = await createClient();
  const date = String(formData.get("date") ?? "").trim() || new Date().toISOString().slice(0, 10);

  let hasMeasurement = false;
  const measurementValues: Record<string, number | null> = {};
  for (const field of MEASUREMENT_FIELDS) {
    const raw = String(formData.get(field) ?? "").trim();
    measurementValues[field] = raw ? Number(raw) : null;
    if (raw) hasMeasurement = true;
  }
  const measurementNotes = String(formData.get("measurement_notes") ?? "").trim();
  if (hasMeasurement || measurementNotes) {
    const { error } = await supabase.from("measurements").insert({
      client_id: clientId,
      date,
      ...measurementValues,
      notes: measurementNotes || null,
      logged_by: "coach",
    });
    if (error) throw new Error(error.message);
  }

  const satisfactionRaw = String(formData.get("satisfaction") ?? "").trim();
  const whatWorking = String(formData.get("what_working") ?? "").trim();
  const whatWouldHelp = String(formData.get("what_would_help") ?? "").trim();
  const anythingElse = String(formData.get("anything_else") ?? "").trim();
  const testimonialConsent = formData.get("testimonial_consent") === "on";
  if (satisfactionRaw || whatWorking || whatWouldHelp || anythingElse || testimonialConsent) {
    const { error } = await supabase.from("service_checkins").insert({
      client_id: clientId,
      date,
      satisfaction: satisfactionRaw ? Number(satisfactionRaw) : null,
      what_working: whatWorking || null,
      what_would_help: whatWouldHelp || null,
      anything_else: anythingElse || null,
      testimonial_consent: testimonialConsent,
    });
    if (error) throw new Error(error.message);
  }

  const inpersonGoalRaw = String(formData.get("weekly_inperson_goal") ?? "").trim();
  const soloGoalRaw = String(formData.get("weekly_solo_goal") ?? "").trim();
  const nutritionGoalRaw = String(formData.get("nutrition_goal") ?? "").trim();
  const { error: goalError } = await supabase
    .from("clients")
    .update({
      weekly_inperson_goal: inpersonGoalRaw ? Number(inpersonGoalRaw) : null,
      weekly_solo_goal: soloGoalRaw ? Number(soloGoalRaw) : null,
      nutrition_goal: nutritionGoalRaw ? Number(nutritionGoalRaw) : null,
    })
    .eq("id", clientId);
  if (goalError) throw new Error(goalError.message);

  revalidatePath(`/coach/clients/${clientId}`);
  redirect(`/coach/clients/${clientId}`);
}

export async function addClientSchedule(clientId: string, formData: FormData) {
  const supabase = await createClient();

  const dayOfWeek = String(formData.get("day_of_week") ?? "");
  const timeOfDay = String(formData.get("time_of_day") ?? "");
  const label = String(formData.get("label") ?? "").trim();
  const durationRaw = String(formData.get("duration_minutes") ?? "60");
  const durationMinutes = durationRaw === "30" ? 30 : 60;
  const cadenceRaw = String(formData.get("cadence") ?? "weekly");
  const cadence: ScheduleCadence =
    cadenceRaw === "biweekly" || cadenceRaw === "monthly" ? cadenceRaw : "weekly";
  // anchor_date only matters once cadence isn't weekly (interval 1 always
  // matches regardless of anchor) -- defaults to today so a weekly add
  // doesn't force her to think about it.
  const anchorDateRaw = String(formData.get("anchor_date") ?? "").trim();
  const anchorDate = anchorDateRaw || toDateString(nowInBusinessTz());

  if (dayOfWeek === "" || !timeOfDay) {
    throw new Error("Day and time are required.");
  }
  if (cadence !== "weekly" && !anchorDateRaw) {
    throw new Error("Pick which week this slot starts on.");
  }

  const { error } = await supabase.from("client_schedules").insert({
    client_id: clientId,
    day_of_week: Number(dayOfWeek),
    time_of_day: timeOfDay,
    duration_minutes: durationMinutes,
    label: label || null,
    cadence,
    anchor_date: anchorDate,
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}/schedule`);
  revalidatePath(`/coach/clients/${clientId}`);
}

export async function removeClientSchedule(
  scheduleId: string,
  clientId: string
) {
  const supabase = await createClient();

  const { data: schedule } = await supabase
    .from("client_schedules")
    .select("day_of_week, time_of_day")
    .eq("id", scheduleId)
    .single();

  const { error } = await supabase
    .from("client_schedules")
    .delete()
    .eq("id", scheduleId);

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}/schedule`);
  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/schedule");

  // Mirror the removal to a booking partner's matching recurring slot, if
  // any -- a "lost cause" removal is meant to end the pair's booking
  // together, not leave the partner still expected to show up alone.
  if (!schedule) return;
  const { data: client } = await supabase
    .from("clients")
    .select("partner_client_id")
    .eq("id", clientId)
    .single();
  if (!client?.partner_client_id) return;

  const { data: partnerSchedule } = await supabase
    .from("client_schedules")
    .select("id")
    .eq("client_id", client.partner_client_id)
    .eq("day_of_week", schedule.day_of_week)
    .eq("time_of_day", schedule.time_of_day)
    .maybeSingle();
  if (!partnerSchedule) return;

  try {
    const { error: partnerError } = await supabase
      .from("client_schedules")
      .delete()
      .eq("id", partnerSchedule.id);
    if (partnerError) throw new Error(partnerError.message);
    revalidatePath(`/coach/clients/${client.partner_client_id}/schedule`);
    revalidatePath(`/coach/clients/${client.partner_client_id}`);
  } catch (err) {
    console.error("Failed to mirror schedule removal to booking partner", err);
  }
}

export async function updatePaymentMethods(formData: FormData) {
  const supabase = await createClient();

  const textOrNull = (name: string) => {
    const v = String(formData.get(name) ?? "").trim();
    return v || null;
  };

  const { error } = await supabase
    .from("business_settings")
    .update({
      cash_app_cashtag: textOrNull("cash_app_cashtag"),
      zelle_info: textOrNull("zelle_info"),
      cash_note: textOrNull("cash_note"),
      google_meet_link: textOrNull("google_meet_link"),
      session_address: textOrNull("session_address"),
      session_location_notes: textOrNull("session_location_notes"),
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/settings");
  revalidatePath("/client/dashboard");
  revalidatePath("/client/schedule");
}

export async function updateWeatherZip(formData: FormData) {
  const supabase = await createClient();
  const zip = String(formData.get("weather_zip") ?? "").trim();
  if (zip && !/^\d{5}$/.test(zip)) {
    throw new Error("Enter a 5-digit US zip code.");
  }

  const { error } = await supabase
    .from("business_settings")
    .update({ weather_zip: zip || null, updated_at: new Date().toISOString() })
    .eq("id", true);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/settings");
}

export async function updateBusinessFinanceSettings(formData: FormData) {
  const supabase = await createClient();

  const rateRaw = String(formData.get("estimated_tax_rate") ?? "").trim();

  const { error } = await supabase
    .from("business_finance_settings")
    .update({
      estimated_tax_rate: rateRaw ? Number(rateRaw) : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/finances");
}

export async function addExpense(formData: FormData) {
  const supabase = await createClient();

  const date = String(formData.get("date") ?? "");
  const category = String(formData.get("category") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const amount = String(formData.get("amount") ?? "");

  if (!date || !category || !amount) {
    throw new Error("Date, category, and amount are required.");
  }

  const { error } = await supabase.from("business_expenses").insert({
    date,
    category,
    description,
    amount: Number(amount),
  });

  if (error) throw new Error(error.message);

  revalidatePath("/coach/finances");
}

export async function deleteExpense(expenseId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("business_expenses")
    .delete()
    .eq("id", expenseId);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/finances");
}

export async function addCredential(formData: FormData) {
  const supabase = await createClient();

  const label = String(formData.get("label") ?? "").trim();
  const renewalDate = String(formData.get("renewal_date") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!label || !renewalDate) {
    throw new Error("Label and renewal date are required.");
  }

  const { error } = await supabase.from("business_credentials").insert({
    label,
    renewal_date: renewalDate,
    notes: notes || null,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/coach/finances");
}

export async function deleteCredential(credentialId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("business_credentials")
    .delete()
    .eq("id", credentialId);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/finances");
}

const MANUAL_PAYMENT_KINDS = ["session", "retainer", "barter"] as const;

export async function addPayment(clientId: string, formData: FormData) {
  const supabase = await createClient();

  const description = String(formData.get("description") ?? "").trim();
  const amount = String(formData.get("amount") ?? "");
  const dueDate = String(formData.get("due_date") ?? "");
  const kindRaw = String(formData.get("kind") ?? "session");
  const kind = (MANUAL_PAYMENT_KINDS as readonly string[]).includes(kindRaw)
    ? kindRaw
    : "session";

  if (!description || !amount || !dueDate) {
    throw new Error("Description, amount, and due date are required.");
  }

  const { error } = await supabase.from("payments").insert({
    client_id: clientId,
    description,
    amount: Number(amount),
    due_date: dueDate,
    kind,
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  redirect(`/coach/clients/${clientId}?tab=payments`);
}

export async function addPaymentFromLedger(formData: FormData) {
  const supabase = await createClient();

  const clientId = String(formData.get("client_id") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const amount = String(formData.get("amount") ?? "");
  const dueDate = String(formData.get("due_date") ?? "");

  if (!clientId || !description || !amount || !dueDate) {
    throw new Error("Client, description, amount, and due date are required.");
  }

  const { error } = await supabase.from("payments").insert({
    client_id: clientId,
    description,
    amount: Number(amount),
    due_date: dueDate,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/coach/finances");
  revalidatePath(`/coach/clients/${clientId}`);
}

export async function markPaymentPaid(paymentId: string, clientId: string) {
  const supabase = await createClient();

  const today = new Date().toISOString().slice(0, 10);

  const { error } = await supabase
    .from("payments")
    .update({ paid_on: today })
    .eq("id", paymentId);

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/finances");
}

// Forgives any payment row outright -- a session fee, a late cancellation
// fee, a hold/retainer fee, anything in `payments` -- without counting it
// as real income the way markPaymentPaid would. Leaves paid_on untouched;
// every overdue/due/unpaid check across the app treats waived_on is not
// null the same as paid for "nothing outstanding" purposes.
export async function waivePayment(paymentId: string, clientId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("payments")
    .update({ waived_on: new Date().toISOString() })
    .eq("id", paymentId);

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/finances");
}

// Starts a comp session package for a client (a silent-auction donation, a
// giveaway, a referral perk, etc.) -- see 0105_comp_session_packages for the
// full lifecycle. session_value drives clients.session_rate for as long as
// the package is active, so a comp session logged "waived" shows its real
// dollar value, and so "Add payment" pre-fills the right amount once the
// client is in the discounted-rate window.
export async function createCompPackage(clientId: string, formData: FormData) {
  const supabase = await createClient();

  const label = String(formData.get("label") ?? "").trim();
  const session_value = Number(formData.get("session_value") ?? "");
  const comp_sessions_total = Number(formData.get("comp_sessions_total") ?? "");
  const discountRateRaw = String(formData.get("discount_rate") ?? "").trim();
  const discount_rate = discountRateRaw ? Number(discountRateRaw) : null;
  const discount_sessions_total = discount_rate
    ? Number(String(formData.get("discount_sessions_total") ?? "0") || "0")
    : 0;

  if (!label || !session_value || !comp_sessions_total) {
    throw new Error("Label, session value, and number of comp sessions are required.");
  }

  const { data: existingActive } = await supabase
    .from("comp_session_packages")
    .select("id")
    .eq("client_id", clientId)
    .is("completed_at", null)
    .maybeSingle();
  if (existingActive) {
    throw new Error(
      "This client already has an active comp package. Cancel or complete it first."
    );
  }

  const { data: client } = await supabase
    .from("clients")
    .select("session_rate")
    .eq("id", clientId)
    .maybeSingle();

  const { error } = await supabase.from("comp_session_packages").insert({
    client_id: clientId,
    label,
    session_value,
    comp_sessions_total,
    discount_rate,
    discount_sessions_total,
    previous_session_rate: client?.session_rate ?? null,
  });

  if (error) throw new Error(error.message);

  await supabase.from("clients").update({ session_rate: session_value }).eq("id", clientId);

  revalidatePath(`/coach/clients/${clientId}`);
  redirect(`/coach/clients/${clientId}?tab=payments`);
}

// Marks that the client signed on for recurring training before leaving
// their last comp session -- switches them into the discounted-rate
// window if the package offers one, otherwise closes the package out
// immediately and restores their prior rate.
export async function markCompPackageConverted(packageId: string, clientId: string) {
  const supabase = await createClient();

  const { data: pkg } = await supabase
    .from("comp_session_packages")
    .select("*")
    .eq("id", packageId)
    .maybeSingle();
  if (!pkg) throw new Error("Comp package not found.");

  const hasDiscountPhase = pkg.discount_rate != null && pkg.discount_sessions_total > 0;
  const now = new Date().toISOString();

  const { error } = await supabase
    .from("comp_session_packages")
    .update({
      signed_on_recurring_at: now,
      completed_at: hasDiscountPhase ? null : now,
    })
    .eq("id", packageId);
  if (error) throw new Error(error.message);

  await supabase
    .from("clients")
    .update({
      session_rate: hasDiscountPhase ? pkg.discount_rate : pkg.previous_session_rate,
    })
    .eq("id", clientId);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Voids a comp package early (the client disappeared mid-way, a mistake
// when setting it up, etc.) and restores whatever session_rate the client
// had before it started.
export async function cancelCompPackage(packageId: string, clientId: string) {
  const supabase = await createClient();

  const { data: pkg } = await supabase
    .from("comp_session_packages")
    .select("previous_session_rate")
    .eq("id", packageId)
    .maybeSingle();
  if (!pkg) throw new Error("Comp package not found.");

  const { error } = await supabase
    .from("comp_session_packages")
    .update({ completed_at: new Date().toISOString() })
    .eq("id", packageId);
  if (error) throw new Error(error.message);

  await supabase
    .from("clients")
    .update({ session_rate: pkg.previous_session_rate })
    .eq("id", clientId);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Marks a client's weekly digest as reviewed -- a distinct signal from
// program_last_updated_at, since looking a client over and deciding
// nothing needs to change is a real outcome, not the same as having
// actually edited their program.
export async function markDigestReviewed(clientId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({ digest_reviewed_at: new Date().toISOString() })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/digest");
}

export async function updateLegalDocument(
  documentId: string,
  currentVersion: number,
  formData: FormData
) {
  const supabase = await createClient();

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const requiresSignature = formData.get("requires_signature") === "on";

  if (!title || !body) {
    throw new Error("Title and body are required.");
  }

  // Bumping the version means every client's existing acknowledgment (tied
  // to the version they signed) no longer covers this text -- they'll be
  // asked to review and re-acknowledge next time they visit.
  const { error } = await supabase
    .from("legal_documents")
    .update({
      title,
      body,
      requires_signature: requiresSignature,
      version: currentVersion + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", documentId);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/documents");
}

export async function setClientDocumentAssignment(
  clientId: string,
  documentId: string,
  assigned: boolean
) {
  const supabase = await createClient();

  if (assigned) {
    const { error } = await supabase
      .from("client_document_assignments")
      .upsert(
        { client_id: clientId, document_id: documentId },
        { onConflict: "client_id,document_id" }
      );
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("client_document_assignments")
      .delete()
      .eq("client_id", clientId)
      .eq("document_id", documentId);
    if (error) throw new Error(error.message);
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/client/documents");
}

// Records a document as signed on paper (or through some other means)
// before this feature -- or the app itself -- existed, so the client isn't
// made to redo it digitally. Writes the same acknowledgment row the
// client's own digital signature would, just with signed_via/
// external_file_path set instead -- the client's Documents page only
// renders its sign form when no ack row exists yet, so this alone is
// enough to suppress it for that client/document.
export async function recordExternalDocumentSignature(
  clientId: string,
  documentId: string,
  formData: FormData
) {
  const supabase = await createClient();

  const signed_name = String(formData.get("signed_name") ?? "").trim();
  if (!signed_name) throw new Error("Whose name is on the signed form?");

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("Attach a scan or photo of the signed document.");
  }

  const { data: doc, error: docError } = await supabase
    .from("legal_documents")
    .select("version")
    .eq("id", documentId)
    .single();
  if (docError || !doc) throw new Error("Document not found.");

  const path = `${clientId}/documents/${documentId}-${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error: uploadError } = await supabase.storage
    .from("form-checks")
    .upload(path, file, { contentType: file.type });
  if (uploadError) throw new Error(uploadError.message);

  const { error } = await supabase.from("client_document_acknowledgments").upsert(
    {
      client_id: clientId,
      document_id: documentId,
      document_version: doc.version,
      signed_name,
      signed_via: "external",
      external_file_path: path,
      acknowledged_at: new Date().toISOString(),
    },
    { onConflict: "client_id,document_id,document_version" }
  );
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

export async function addClientForAccount(userId: string, formData: FormData) {
  const supabase = await createClient();

  const name = String(formData.get("name") ?? "").trim();
  const care_profile_id = String(formData.get("care_profile_id") ?? "");
  const days_per_week = String(formData.get("days_per_week") ?? "");
  const session_mode = String(formData.get("session_mode") ?? "");
  const sessionsAllottedRaw = String(formData.get("sessions_allotted") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!name || !care_profile_id) {
    throw new Error("Name and care profile are required.");
  }

  const { data, error } = await supabase
    .from("clients")
    .insert({
      name,
      user_id: userId,
      care_profile_id,
      days_per_week: days_per_week ? Number(days_per_week) : null,
      session_mode: session_mode || null,
      sessions_allotted: sessionsAllottedRaw
        ? Number(sessionsAllottedRaw)
        : null,
      notes: notes || null,
    })
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  const { error: phaseError } = await supabase
    .from("client_phase_history")
    .insert({
      client_id: data.id,
      cycle_number: 1,
      phase: "1",
      started_on: new Date().toISOString().slice(0, 10),
      planned_weeks: 4,
    });

  if (phaseError) throw new Error(phaseError.message);

  revalidatePath("/coach/signups");
  revalidatePath("/coach/sign-ons");
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
  redirect(`/coach/clients/${data.id}`);
}

export async function linkExistingClientToAccount(
  userId: string,
  clientId: string
) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({ user_id: userId })
    .eq("id", clientId);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/signups");
  revalidatePath("/coach/sign-ons");
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
  revalidatePath(`/coach/clients/${clientId}`);
}

// Rejects a pending signup that isn't a real client -- test accounts,
// someone who signed up by mistake, etc. Deletes the actual login (auth
// user), which cascades to their profiles row, so it stops showing up on
// Signups entirely rather than just being hidden. Doesn't touch any
// `clients` row, since a pending signup by definition has none yet.
export async function rejectSignup(userId: string) {
  const admin = createAdminClient();

  const { error } = await admin.auth.admin.deleteUser(userId);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/signups");
  revalidatePath("/coach/sign-ons");
}

// Links two clients as booking partners -- "semi-merged" for scheduling
// only (booking/rescheduling/cancelling one mirrors to the other), while
// everything else about them (program, phase, goals, payments) stays
// completely separate. Always symmetric: setting A's partner to B also
// sets B's partner to A, and clears whichever partner either of them had
// before, since a client can only ever be paired with one other client
// at a time. This doesn't touch either client's existing schedule --
// linking just means future booking/reschedule/cancel actions from
// either side apply to both going forward.
export async function setClientPartner(clientId: string, partnerClientId: string | null) {
  const supabase = await createClient();

  const { data: client } = await supabase
    .from("clients")
    .select("partner_client_id")
    .eq("id", clientId)
    .single();
  const previousPartnerId = client?.partner_client_id ?? null;

  if (previousPartnerId && previousPartnerId !== partnerClientId) {
    const { error } = await supabase
      .from("clients")
      .update({ partner_client_id: null })
      .eq("id", previousPartnerId);
    if (error) throw new Error(error.message);
  }

  if (partnerClientId) {
    // The new partner might already be paired with someone else -- break
    // that pairing first so no client ever ends up with a one-way link.
    const { data: newPartner } = await supabase
      .from("clients")
      .select("partner_client_id")
      .eq("id", partnerClientId)
      .single();
    if (newPartner?.partner_client_id && newPartner.partner_client_id !== clientId) {
      const { error } = await supabase
        .from("clients")
        .update({ partner_client_id: null })
        .eq("id", newPartner.partner_client_id);
      if (error) throw new Error(error.message);
    }
  }

  const { error: clientError } = await supabase
    .from("clients")
    .update({ partner_client_id: partnerClientId })
    .eq("id", clientId);
  if (clientError) throw new Error(clientError.message);

  if (partnerClientId) {
    const { error: partnerError } = await supabase
      .from("clients")
      .update({ partner_client_id: clientId })
      .eq("id", partnerClientId);
    if (partnerError) throw new Error(partnerError.message);
  }

  revalidatePath(`/coach/clients/${clientId}`);
  if (partnerClientId) revalidatePath(`/coach/clients/${partnerClientId}`);
  if (previousPartnerId) revalidatePath(`/coach/clients/${previousPartnerId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

export async function updateClientProfile(clientId: string, formData: FormData) {
  const supabase = await createClient();

  const textOrNull = (name: string) => {
    const v = String(formData.get(name) ?? "").trim();
    return v || null;
  };

  const payment_schedule = String(formData.get("payment_schedule") ?? "");
  const session_mode = String(formData.get("session_mode") ?? "");
  const care_profile_id = String(formData.get("care_profile_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const timezone = String(formData.get("timezone") ?? "").trim();
  const pro_bono_rate_raw = String(formData.get("pro_bono_rate") ?? "").trim();
  const daily_calorie_goal_raw = String(formData.get("daily_calorie_goal") ?? "").trim();
  const session_rate_raw = String(formData.get("session_rate") ?? "").trim();

  const { error } = await supabase
    .from("clients")
    .update({
      ...(name ? { name } : {}),
      ...(care_profile_id ? { care_profile_id } : {}),
      ...(timezone ? { timezone } : {}),
      preferred_name: textOrNull("preferred_name"),
      date_of_birth: textOrNull("date_of_birth"),
      phone: textOrNull("phone"),
      email: textOrNull("email"),
      emergency_contact_name: textOrNull("emergency_contact_name"),
      emergency_contact_phone: textOrNull("emergency_contact_phone"),
      physician_name: textOrNull("physician_name"),
      physician_phone: textOrNull("physician_phone"),
      start_date: textOrNull("start_date"),
      payment_schedule: payment_schedule || null,
      session_mode: session_mode || null,
      video_sessions_enabled: formData.get("video_sessions_enabled") === "on",
      primary_goal: textOrNull("primary_goal"),
      secondary_goal: textOrNull("secondary_goal"),
      key_health_notes: textOrNull("key_health_notes"),
      symptom_tracker_enabled: formData.get("symptom_tracker_enabled") === "on",
      pro_bono: formData.get("pro_bono") === "on",
      pro_bono_rate: pro_bono_rate_raw ? Number(pro_bono_rate_raw) : null,
      calorie_goal_enabled: formData.get("calorie_goal_enabled") === "on",
      daily_calorie_goal: daily_calorie_goal_raw ? Number(daily_calorie_goal_raw) : null,
      is_test: formData.get("is_test") === "on",
      session_rate: session_rate_raw ? Number(session_rate_raw) : null,
      self_led: formData.get("self_led") === "on",
      flex_scheduling: formData.get("flex_scheduling") === "on",
    })
    .eq("id", clientId);

  if (error) throw new Error(error.message);

  // Bootstraps phase tracking for a client who never got a starting
  // client_phase_history row -- normally created automatically when a
  // client is first added, but a legacy client (predating the care
  // profile/phase system) or one added without a care profile never got
  // one, and without it their program page has no phase to pull days
  // from even once a care profile is set.
  if (care_profile_id) {
    const { data: existingPhase } = await supabase
      .from("client_phase_history")
      .select("id")
      .eq("client_id", clientId)
      .limit(1)
      .maybeSingle();

    if (!existingPhase) {
      const { error: phaseError } = await supabase
        .from("client_phase_history")
        .insert({
          client_id: clientId,
          cycle_number: 1,
          phase: "1",
          started_on: new Date().toISOString().slice(0, 10),
          planned_weeks: 4,
        });
      if (phaseError) throw new Error(phaseError.message);
    }
  }

  revalidatePath(`/coach/clients/${clientId}`);
}

// Puts a client's membership on hold: no standing sessions, but their app
// access and spot are reserved. The first FREE_HOLD_DAYS are free -- no
// retainer payment is created here. The daily cron (see
// src/app/api/cron/reminders/route.ts) starts billing the flat weekly
// retainer only once a hold has run longer than that, and keeps rolling a
// new week forward for as long as hold_started_at stays set.
export async function startClientHold(clientId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({ hold_started_at: new Date().toISOString() })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

export async function endClientHold(clientId: string) {
  const supabase = await createClient();

  // Resets the waiver too -- a later, unrelated hold shouldn't silently
  // inherit "this one's free" from whatever was true the last time.
  const { error } = await supabase
    .from("clients")
    .update({ hold_started_at: null, hold_retainer_waived: false })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

// Marks an active hold as permanent and free -- the weekly retainer-billing
// cron (see api/cron/reminders) skips creating payments for this client
// while it's true, for as long as the hold itself stays active. Doesn't
// touch any retainer payments already on the books (paid or not); only
// stops new ones from being created going forward.
export async function setHoldRetainerWaived(clientId: string, waived: boolean) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({ hold_retainer_waived: waived })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

// Moves a client onto a once-a-month, pay-per-visit arrangement -- in
// person, pay-as-you-go (no recurring access fee), and no standing
// weekly schedule since there isn't one anymore (deactivated rather than
// deleted, so the history stays if she ever switches back). monthly_checkin
// itself is what tells the dashboard/roster/risk-score/inactivity-nudge
// checks to use a longer, once-a-month-appropriate window instead of
// flagging her as gone quiet between visits, and to stop expecting
// days_per_week-worth of weekly sessions out of her for the consistency-%
// math (days_per_week itself is left alone -- the DB requires it be
// between 1 and 6, so it can't just go to 0 to mean "not weekly").
export async function switchClientToMonthlyCheckIn(clientId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({
      monthly_checkin: true,
      session_mode: "in_person",
      payment_schedule: "pay_as_you_go",
    })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  const { error: scheduleError } = await supabase
    .from("client_schedules")
    .update({ active: false })
    .eq("client_id", clientId)
    .eq("active", true);
  if (scheduleError) throw new Error(scheduleError.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
  revalidatePath("/coach/schedule");
}

// Just clears the flag -- session_mode/payment_schedule/days_per_week and
// her weekly schedule are left for the coach to set back up deliberately
// (via the normal edit form + re-adding schedule slots), since "back to
// what" isn't something to guess at automatically.
export async function switchClientToFullCoaching(clientId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({ monthly_checkin: false })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

const OVERRIDABLE_FLAGS = ["inactive", "high_risk", "session_not_logged"] as const;

// Dismisses a roster "attention" flag she already knows the story behind
// (a known vacation, an injury she's tracking outside the app, etc.),
// keeping why and for how long as a record rather than just silently
// clearing it. Leaving until_date blank makes it stand until she clears it
// herself; setting one lets the flag start showing again on its own once
// that day passes.
export async function addFlagOverride(clientId: string, formData: FormData) {
  const supabase = await createClient();

  const flag_key = String(formData.get("flag_key") ?? "");
  if (!(OVERRIDABLE_FLAGS as readonly string[]).includes(flag_key)) {
    throw new Error("Unknown flag.");
  }
  const reason = String(formData.get("reason") ?? "").trim();
  if (!reason) throw new Error("A reason is required.");
  const untilRaw = String(formData.get("until_date") ?? "").trim();

  const { error } = await supabase.from("client_flag_overrides").insert({
    client_id: clientId,
    flag_key,
    reason,
    until_date: untilRaw || null,
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

export async function clearFlagOverride(clientId: string, overrideId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("client_flag_overrides")
    .delete()
    .eq("id", overrideId)
    .eq("client_id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

// Marks "today" as when a virtual-async client's program was last updated,
// so their dashboard can show something concrete in place of a
// next-session card. Deliberately a manual button rather than something
// wired into every program-override mutation -- keeps the signal
// intentional (Mickey confirming she actually updated it for the
// week/cycle) rather than firing on every minor tweak.
export async function touchProgramUpdated(clientId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update({ program_last_updated_at: new Date().toISOString() })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

export async function archiveClient(clientId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
  redirect("/coach/roster");
}

export async function unarchiveClient(clientId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update({ archived_at: null })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

export async function addClientNote(clientId: string, formData: FormData) {
  const supabase = await createClient();
  const note = String(formData.get("note") ?? "").trim();
  if (!note) return;
  const priority = formData.get("priority") === "on";

  const { error } = await supabase
    .from("client_notes")
    .insert({ client_id: clientId, note, priority });
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Stamps today as the last time she checked on a self-led client, and
// (if she wrote anything) drops it in the same client_notes list every
// other note lives in -- a self-led check-in is really just a note with
// a timestamp the roster flag can watch.
export async function logSelfLedCheckin(clientId: string, formData: FormData) {
  const supabase = await createClient();
  const note = String(formData.get("note") ?? "").trim();

  const { error } = await supabase
    .from("clients")
    .update({ self_led_last_checkin: new Date().toISOString().slice(0, 10) })
    .eq("id", clientId);
  if (error) throw new Error(error.message);

  if (note) {
    const { error: noteError } = await supabase
      .from("client_notes")
      .insert({ client_id: clientId, note: `Self-led check-in: ${note}` });
    if (noteError) throw new Error(noteError.message);
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
}

export async function deleteClientNote(clientId: string, noteId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("client_notes")
    .delete()
    .eq("id", noteId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

export async function addHabitForClient(clientId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_habits")
    .insert({ client_id: clientId, name: trimmed, created_by: "coach" });
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Fleshes out a habit's cadence/target/category after the fact -- most
// habits start as a quick name-only add (above, or from the client's own
// side) and get these details filled in later rather than up front.
export async function updateHabitDetailsForClient(
  clientId: string,
  habitId: string,
  formData: FormData
) {
  const details = parseHabitDetailsFormData(formData);

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_habits")
    .update(details)
    .eq("id", habitId)
    .eq("client_id", clientId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

export async function addMilestone(clientId: string, formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  if (!title) throw new Error("Title is required.");
  const targetDate = String(formData.get("target_date") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  const supabase = await createClient();
  const { error } = await supabase.from("client_milestones").insert({
    client_id: clientId,
    title,
    target_date: targetDate,
    notes,
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

export async function deleteMilestone(clientId: string, milestoneId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("client_milestones")
    .delete()
    .eq("id", milestoneId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

export async function markMilestoneAchieved(
  clientId: string,
  milestoneId: string,
  formData: FormData
) {
  const achievedNote = String(formData.get("achieved_note") ?? "").trim() || null;
  const supabase = await createClient();

  const { data: milestone, error } = await supabase
    .from("client_milestones")
    .update({ achieved_at: new Date().toISOString(), achieved_note: achievedNote })
    .eq("id", milestoneId)
    .select("title")
    .single();
  if (error) throw new Error(error.message);

  // Best-effort -- a missing/unreachable login email shouldn't block marking
  // the milestone itself as achieved.
  try {
    const { data: client } = await supabase
      .from("clients")
      .select("name, user_id, language")
      .eq("id", clientId)
      .single();
    if (client?.user_id) {
      const admin = createAdminClient();
      const { data: userResult } = await admin.auth.admin.getUserById(client.user_id);
      if (userResult?.user?.email) {
        await sendMilestoneAchievedEmail(
          userResult.user.email,
          client.name,
          milestone.title,
          achievedNote,
          client.language
        );
      }
    }
  } catch (emailError) {
    console.error("Failed to send milestone email", emailError);
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/client/milestones");
  revalidatePath("/client/dashboard");
}

export async function unmarkMilestoneAchieved(clientId: string, milestoneId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("client_milestones")
    .update({ achieved_at: null, achieved_note: null })
    .eq("id", milestoneId);
  if (error) throw new Error(error.message);

  revalidatePath(`/coach/clients/${clientId}`);
}

// Best-effort bookkeeping so the Motherboard knows the coach has actually
// seen this client's latest activity -- never blocks the page if it fails.
// Must be invoked as a real action (from a Client Component, e.g. on
// mount) rather than awaited during a Server Component's render -- the
// revalidatePath call below is a no-op (or throws) otherwise, which is
// exactly why the Motherboard's document/cancellation flags used to keep
// showing after the coach had already viewed the client.
export async function touchClientViewed(clientId: string) {
  try {
    const supabase = await createClient();
    await supabase
      .from("clients")
      .update({ last_viewed_at: new Date().toISOString() })
      .eq("id", clientId);
    revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
  } catch (err) {
    console.error("Failed to record client view", err);
  }
}

// ---- Community board moderation ----

export async function addCommunityCommentAsCoach(postId: string, formData: FormData) {
  const body = String(formData.get("body") ?? "").trim();
  if (!body) throw new Error("Comment can't be empty.");

  const supabase = await createClient();
  const { error } = await supabase.from("community_post_comments").insert({
    post_id: postId,
    client_id: null,
    author_role: "coach",
    body,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/coach/community");
  revalidatePath("/client/community");
}

export async function deleteCommunityPostAsCoach(postId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("community_posts").delete().eq("id", postId);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/community");
  revalidatePath("/client/community");
}

export async function deleteCommunityCommentAsCoach(commentId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("community_post_comments")
    .delete()
    .eq("id", commentId);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/community");
  revalidatePath("/client/community");
}

// ---- Availability & coach-initiated cancellations ----

async function clientLoginEmail(userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const admin = createAdminClient();
  const { data } = await admin.auth.admin.getUserById(userId);
  return data?.user?.email ?? null;
}

export async function addCoachAvailability(formData: FormData) {
  const supabase = await createClient();

  const day_of_week = Number(formData.get("day_of_week") ?? "");
  const start_time = String(formData.get("start_time") ?? "").trim();
  const end_time = String(formData.get("end_time") ?? "").trim();

  if (
    Number.isNaN(day_of_week) ||
    day_of_week < 0 ||
    day_of_week > 6 ||
    !start_time ||
    !end_time
  ) {
    throw new Error("Day, start time, and end time are required.");
  }
  if (end_time <= start_time) {
    throw new Error("End time must be after start time.");
  }

  const { error } = await supabase
    .from("coach_availability")
    .insert({ day_of_week, start_time, end_time });
  if (error) throw new Error(error.message);

  revalidatePath("/coach/availability");
}

export async function removeCoachAvailability(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("coach_availability").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/availability");
}

// Inserts (or, for a whole day, upserts) one coach_blocked_dates row and
// auto-cancels whichever clients had a session inside that window --
// anyone whose recurring weekly time falls on this weekday (and isn't
// already resolved for this exact date) plus anyone with a one-off
// confirmed ("scheduled") occurrence on this exact date. When the block
// is partial, only sessions whose time actually falls inside the blocked
// window are cancelled -- everything else that day is untouched. Shared
// by blockDate (the Availability page's own blocker) and anything else
// that needs to reserve a window on the calendar -- group classes and
// workshops among them -- so they all get the exact same "don't leave a
// client double-booked into it" behavior for free. Returns the blocked
// row's id.
export async function blockOneCoachDate(
  supabase: Awaited<ReturnType<typeof createClient>>,
  params: {
    date: string;
    reason: string | null;
    start_time: string | null;
    end_time: string | null;
  }
): Promise<string> {
  const { date, reason, start_time, end_time } = params;
  const isPartial = !!(start_time && end_time);

  // A whole-day block is unique per date (upsert-able); a partial
  // time-range block isn't unique -- a date can have several -- so it's
  // always a fresh insert.
  let blockedId: string;
  if (isPartial) {
    const { data, error } = await supabase
      .from("coach_blocked_dates")
      .insert({ blocked_date: date, reason, start_time, end_time })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    blockedId = data.id;
  } else {
    const { data: existing } = await supabase
      .from("coach_blocked_dates")
      .select("id")
      .eq("blocked_date", date)
      .is("start_time", null)
      .maybeSingle();
    if (existing) {
      const { error } = await supabase
        .from("coach_blocked_dates")
        .update({ reason })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
      blockedId = existing.id;
    } else {
      const { data, error } = await supabase
        .from("coach_blocked_dates")
        .insert({ blocked_date: date, reason, start_time: null, end_time: null })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      blockedId = data.id;
    }
  }

  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const startNorm = start_time?.slice(0, 5) ?? null;
  const endNorm = end_time?.slice(0, 5) ?? null;
  function timeInBlockedRange(timeOfDay: string | null): boolean {
    if (!isPartial) return true;
    if (!timeOfDay) return false;
    const norm = timeOfDay.slice(0, 5);
    return norm >= startNorm! && norm < endNorm!;
  }

  const [{ data: schedules }, { data: dateOccurrences }] = await Promise.all([
    supabase
      .from("client_schedules")
      .select("client_id, time_of_day, cadence, anchor_date")
      .eq("day_of_week", dayOfWeek)
      .eq("active", true),
    supabase
      .from("session_occurrences")
      .select("client_id, status, notes")
      .eq("occurrence_date", date),
  ]);

  const occurrenceByClient = new Map(
    (dateOccurrences ?? []).map((o) => [o.client_id, o])
  );

  const affectedIds = new Set<string>();
  for (const s of schedules ?? []) {
    if (!cadenceMatchesWeek(s.anchor_date, s.cadence, date)) continue;
    if (!timeInBlockedRange(s.time_of_day)) continue;
    const existing = occurrenceByClient.get(s.client_id);
    if (existing && existing.status !== "scheduled") continue;
    affectedIds.add(s.client_id);
  }
  for (const [clientId, o] of occurrenceByClient) {
    if (o.status !== "scheduled") continue;
    const timeMatch = o.notes?.match(/Confirmed request — (\d{2}:\d{2})/);
    if (!timeInBlockedRange(timeMatch?.[1] ?? null)) continue;
    affectedIds.add(clientId);
  }

  if (affectedIds.size > 0) {
    const { data: affectedClients } = await supabase
      .from("clients")
      .select("id, name, user_id, language")
      .in("id", [...affectedIds]);

    const dayName = DAY_NAMES[dayOfWeek];
    const whenText = isPartial
      ? `${dayName}, ${date} (${formatTimeOfDay(start_time!)}–${formatTimeOfDay(end_time!)})`
      : `${dayName}, ${date}`;
    for (const client of affectedClients ?? []) {
      const { error: cancelError } = await supabase.from("session_occurrences").upsert(
        {
          client_id: client.id,
          occurrence_date: date,
          status: "cancelled",
          cancelled_by: "coach",
          notes: reason
            ? `Coach blocked this time: ${reason}`
            : "Coach blocked this time.",
        },
        { onConflict: "client_id,occurrence_date" }
      );
      if (cancelError) throw new Error(cancelError.message);

      try {
        const email = await clientLoginEmail(client.user_id);
        if (email) {
          await sendDayBlockedEmail(email, client.name, whenText, reason, client.language);
        }
      } catch (emailError) {
        console.error("Failed to send day-blocked email", emailError);
      }

      if (client.user_id) {
        try {
          await sendPushToUser(createAdminClient(), client.user_id, {
            title: "Session cancelled",
            body: `Your session on ${whenText} was cancelled${reason ? `: ${reason}` : "."}`,
            url: "/client/schedule",
          });
        } catch (pushError) {
          console.error("Failed to send day-blocked push", pushError);
        }
      }
    }
  }

  return blockedId;
}

export async function blockDate(formData: FormData) {
  const supabase = await createClient();

  const blocked_date = String(formData.get("blocked_date") ?? "").trim();
  const end_date = String(formData.get("end_date") ?? "").trim() || null;
  const reason = String(formData.get("reason") ?? "").trim() || null;
  const start_time = String(formData.get("start_time") ?? "").trim() || null;
  const end_time = String(formData.get("end_time") ?? "").trim() || null;
  if (!blocked_date) throw new Error("Date is required.");
  if ((start_time && !end_time) || (!start_time && end_time)) {
    throw new Error(
      "Provide both a start and end time, or leave both blank to block the whole day."
    );
  }
  if (start_time && end_time && end_time <= start_time) {
    throw new Error("End time must be after start time.");
  }
  if (end_date && (start_time || end_time)) {
    throw new Error(
      "A date range blocks whole days -- pick a single date to block specific hours."
    );
  }
  if (end_date && end_date < blocked_date) {
    throw new Error("End date must be on or after the start date.");
  }

  const dates: string[] = [blocked_date];
  if (end_date && end_date !== blocked_date) {
    dates.length = 0;
    let cursor = new Date(`${blocked_date}T00:00:00Z`);
    const last = new Date(`${end_date}T00:00:00Z`);
    while (cursor <= last) {
      dates.push(cursor.toISOString().slice(0, 10));
      cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
    }
  }

  for (const date of dates) {
    await blockOneCoachDate(supabase, { date, reason, start_time, end_time });
  }

  revalidatePath("/coach/availability");
  revalidatePath("/coach/schedule");
  revalidatePath("/client/schedule");
  revalidatePath("/client/dashboard");
}

export async function unblockDate(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("coach_blocked_dates").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/availability");
}

// Mirrors the client's own "Cancel" button on /client/schedule, but from
// the coach's side: no late-cancellation fee logic (never applies when
// it's the coach cancelling), and an immediate email so the client has
// something in writing before Mickey follows up by text herself -- unless
// `silent`, for retroactively recording a session that was already
// cancelled outside the app (a text, a call) before she got to marking it
// here. Emailing about that after the fact would just be confusing, so
// it's skipped entirely rather than sent late.
async function coachCancelSessionCore(
  clientId: string,
  occurrenceDate: string,
  clientScheduleId: string | null,
  isEmergency: boolean,
  silent: boolean = false
) {
  const supabase = await createClient();

  const { error } = await supabase.from("session_occurrences").upsert(
    {
      client_id: clientId,
      ...(clientScheduleId ? { client_schedule_id: clientScheduleId } : {}),
      occurrence_date: occurrenceDate,
      status: "cancelled",
      cancelled_by: "coach",
      ...(isEmergency ? { notes: "Client emergency — excused, no charge." } : {}),
    },
    { onConflict: "client_id,occurrence_date" }
  );
  if (error) throw new Error(error.message);

  if (!silent) {
    try {
      const { data: client } = await supabase
        .from("clients")
        .select("name, user_id, language")
        .eq("id", clientId)
        .single();
      if (client) {
        const email = await clientLoginEmail(client.user_id);
        if (email) {
          if (isEmergency) {
            await sendEmergencyCancelledSessionEmail(email, client.name, occurrenceDate, client.language);
          } else {
            await sendCoachCancelledSessionEmail(email, client.name, occurrenceDate, client.language);
          }
        }
      }
    } catch (emailError) {
      console.error("Failed to send coach-cancelled session email", emailError);
    }
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/schedule");
  revalidatePath("/client/schedule");
  revalidatePath("/client/dashboard");
}

// timeOfDay is optional only for backward compatibility with older call
// sites -- without it, a booking partner's matching slot can't be found,
// so the cancellation just applies to this one client as before.
export async function coachCancelSession(
  clientId: string,
  occurrenceDate: string,
  clientScheduleId: string | null,
  isEmergency: boolean = false,
  timeOfDay: string | null = null,
  silent: boolean = false
) {
  await coachCancelSessionCore(clientId, occurrenceDate, clientScheduleId, isEmergency, silent);

  if (!timeOfDay) return;

  const supabase = await createClient();
  const { data: client } = await supabase
    .from("clients")
    .select("partner_client_id")
    .eq("id", clientId)
    .single();
  if (!client?.partner_client_id) return;

  const match = await findPartnerScheduleMatch(supabase, client.partner_client_id, occurrenceDate, timeOfDay);
  if (!match) return;

  try {
    await coachCancelSessionCore(
      client.partner_client_id,
      occurrenceDate,
      match.clientScheduleId,
      isEmergency,
      silent
    );
  } catch (err) {
    console.error("Failed to mirror cancellation to booking partner", err);
  }
}

// For a client who let the coach know outside the app (a text, usually)
// that they can't make an upcoming session, instead of cancelling it
// themselves in the app. Mirrors cancelMySession's late-window
// classification (client/actions.ts), but the fee decision is the
// coach's own call rather than the automatic free-allotment check --
// same reasoning as logSessionOccurrence's retroactive "already
// collected" entry: a manual entry like this is the coach directly
// saying a fee applies (or doesn't), not the automated policy running.
// Deliberately doesn't touch late_cancel_free_remaining for the same
// reason.
async function coachCancelSessionAsClientCore(
  clientId: string,
  occurrenceDate: string,
  clientScheduleId: string | null,
  timeOfDay: string | null,
  waiveLateFee: boolean,
  silent: boolean
) {
  const supabase = await createClient();

  const late = timeOfDay ? isLateCancellation(occurrenceDate, timeOfDay) : false;
  const status = late ? "late_cancelled" : "cancelled";

  const { data: occurrence, error } = await supabase
    .from("session_occurrences")
    .upsert(
      {
        client_id: clientId,
        ...(clientScheduleId ? { client_schedule_id: clientScheduleId } : {}),
        occurrence_date: occurrenceDate,
        status,
        cancelled_by: "client",
        ...(late && waiveLateFee ? { notes: "Late cancellation — fee waived." } : {}),
      },
      { onConflict: "client_id,occurrence_date" }
    )
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  let feeAmount: number | null = null;
  if (late && !waiveLateFee) {
    const { data: client } = await supabase
      .from("clients")
      .select("payment_schedule")
      .eq("id", clientId)
      .single();
    feeAmount = lateCancellationFeeAmount(client?.payment_schedule ?? null);
    const { error: feeError } = await supabase.from("payments").insert({
      client_id: clientId,
      description: "Late cancellation fee",
      amount: feeAmount,
      due_date: occurrenceDate,
      kind: "late_cancellation_fee",
      session_occurrence_id: occurrence.id,
    });
    if (feeError) throw new Error(feeError.message);
  }

  if (!silent) {
    try {
      const { data: client } = await supabase
        .from("clients")
        .select("name, user_id, language")
        .eq("id", clientId)
        .single();
      if (client) {
        const email = await clientLoginEmail(client.user_id);
        if (email) {
          await sendClientCancelledSessionEmail(
            email,
            client.name,
            occurrenceDate,
            feeAmount,
            client.language
          );
        }
      }
    } catch (emailError) {
      console.error("Failed to send client-cancelled session email", emailError);
    }
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath("/coach/schedule");
  revalidatePath("/coach/dashboard");
  revalidatePath("/client/schedule");
  revalidatePath("/client/dashboard");
}

// timeOfDay is optional only for backward compatibility -- without it, a
// booking partner's matching slot can't be found, so the cancellation
// just applies to this one client.
export async function coachCancelSessionAsClient(
  clientId: string,
  occurrenceDate: string,
  clientScheduleId: string | null,
  timeOfDay: string | null,
  waiveLateFee: boolean,
  silent: boolean = false
) {
  await coachCancelSessionAsClientCore(
    clientId,
    occurrenceDate,
    clientScheduleId,
    timeOfDay,
    waiveLateFee,
    silent
  );

  if (!timeOfDay) return;

  const supabase = await createClient();
  const { data: client } = await supabase
    .from("clients")
    .select("partner_client_id")
    .eq("id", clientId)
    .single();
  if (!client?.partner_client_id) return;

  const match = await findPartnerScheduleMatch(supabase, client.partner_client_id, occurrenceDate, timeOfDay);
  if (!match) return;

  try {
    await coachCancelSessionAsClientCore(
      client.partner_client_id,
      occurrenceDate,
      match.clientScheduleId,
      timeOfDay,
      waiveLateFee,
      silent
    );
  } catch (err) {
    console.error("Failed to mirror cancellation to booking partner", err);
  }
}

export async function deleteWorkoutLibraryEntry(templateId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("coach_workout_templates")
    .delete()
    .eq("id", templateId);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/workout-library");
}

// Pushes a saved freestyle workout into one of a care profile's 3 fixed
// day slots for a phase, fully overwriting that day for every client
// currently on that track/phase. Any entry that wasn't picked from the
// exercise autocomplete (no exercise_id) gets a new exercises row
// auto-created from its typed name, reusing an existing row with the
// same name (case-insensitive) if one already exists -- resolved once
// per unique name so logging the same freehand move twice in one
// workout doesn't create two rows.
export async function promoteWorkoutLibraryEntryToTrack(
  templateId: string,
  formData: FormData
) {
  const supabase = await createClient();

  const careProfileId = String(formData.get("care_profile_id") ?? "").trim();
  const phase = String(formData.get("phase") ?? "").trim();
  const dayNumber = Number(formData.get("day_number"));
  const dayLabel = String(formData.get("day_label") ?? "").trim();

  if (!careProfileId) throw new Error("Pick a track.");
  if (!["1", "2", "3", "4"].includes(phase)) throw new Error("Pick a phase.");
  if (![1, 2, 3].includes(dayNumber)) throw new Error("Pick a day.");
  if (!dayLabel) throw new Error("Day label is required.");

  const { data: template, error: templateError } = await supabase
    .from("coach_workout_templates")
    .select("entries")
    .eq("id", templateId)
    .single();
  if (templateError) throw new Error(templateError.message);

  const entries = (template.entries ?? []) as SessionEntry[];
  if (entries.length === 0) throw new Error("This workout has no exercises.");

  const resolvedIdByName = new Map<string, string>();

  async function resolveExerciseId(entry: SessionEntry): Promise<string> {
    const explicitId = entry.substitute_exercise_id || entry.exercise_id;
    if (explicitId) return explicitId;

    const name = entry.exercise.trim();
    const key = name.toLowerCase();
    const cached = resolvedIdByName.get(key);
    if (cached) return cached;

    const { data: existing } = await supabase
      .from("exercises")
      .select("id")
      .ilike("name", name)
      .limit(1)
      .maybeSingle();
    if (existing) {
      resolvedIdByName.set(key, existing.id);
      return existing.id;
    }

    const { data: created, error: createError } = await supabase
      .from("exercises")
      .insert({ name })
      .select("id")
      .single();
    if (createError) throw new Error(createError.message);
    resolvedIdByName.set(key, created.id);
    return created.id;
  }

  const seenExerciseIds = new Set<string>();
  const rows: { exercise_id: string; sets: string | null; reps: string | null }[] = [];
  for (const entry of entries) {
    const exercise_id = await resolveExerciseId(entry);
    if (seenExerciseIds.has(exercise_id)) continue;
    seenExerciseIds.add(exercise_id);
    rows.push({
      exercise_id,
      sets: entry.sets?.trim() || null,
      reps: entry.reps?.trim() || null,
    });
  }

  const { data: day, error: dayError } = await supabase
    .from("program_days")
    .upsert(
      { care_profile_id: careProfileId, phase, day_number: dayNumber, day_label: dayLabel },
      { onConflict: "care_profile_id,phase,day_number" }
    )
    .select("id")
    .single();
  if (dayError) throw new Error(dayError.message);

  const { error: deleteError } = await supabase
    .from("program_day_exercises")
    .delete()
    .eq("program_day_id", day.id);
  if (deleteError) throw new Error(deleteError.message);

  const { error: insertError } = await supabase.from("program_day_exercises").insert(
    rows.map((r, i) => ({
      program_day_id: day.id,
      exercise_id: r.exercise_id,
      position: i,
      sets: r.sets,
      reps: r.reps,
    }))
  );
  if (insertError) throw new Error(insertError.message);

  revalidatePath(`/coach/programs/${careProfileId}`);
  revalidatePath("/coach/workout-library");
}

// Coach's shared food library -- visible to every client (see food_items
// RLS). Described the same "whole amount, however it's known" way as a
// client_recipe (per-serving macros), consistent with how she already
// enters nutrition info elsewhere in the app.
export async function addSharedFoodItem(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Name is required.");

  const numOrNull = (key: string) => {
    const raw = String(formData.get(key) ?? "").trim();
    return raw ? Number(raw) : null;
  };
  const textOrNull = (key: string) => {
    const raw = String(formData.get(key) ?? "").trim();
    return raw || null;
  };

  const supabase = await createClient();
  const { error } = await supabase.from("food_items").insert({
    source: "custom",
    name,
    brand: textOrNull("brand"),
    default_serving_label: textOrNull("default_serving_label"),
    calories_per_serving: numOrNull("calories"),
    protein_g_per_serving: numOrNull("protein_g"),
    carbs_g_per_serving: numOrNull("carbs_g"),
    fat_g_per_serving: numOrNull("fat_g"),
    is_shared: true,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/coach/food-library");
}

export async function updateFoodItem(foodItemId: string, formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Name is required.");

  const numOrNull = (key: string) => {
    const raw = String(formData.get(key) ?? "").trim();
    return raw ? Number(raw) : null;
  };
  const textOrNull = (key: string) => {
    const raw = String(formData.get(key) ?? "").trim();
    return raw || null;
  };

  const supabase = await createClient();
  const { error } = await supabase
    .from("food_items")
    .update({
      name,
      brand: textOrNull("brand"),
      default_serving_label: textOrNull("default_serving_label"),
      calories_per_serving: numOrNull("calories"),
      protein_g_per_serving: numOrNull("protein_g"),
      carbs_g_per_serving: numOrNull("carbs_g"),
      fat_g_per_serving: numOrNull("fat_g"),
      updated_at: new Date().toISOString(),
    })
    .eq("id", foodItemId);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/food-library");
  redirect("/coach/food-library");
}

export async function deleteFoodItem(foodItemId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("food_items").delete().eq("id", foodItemId);
  if (error) throw new Error(error.message);

  revalidatePath("/coach/food-library");
}

// A one-off food idea for one or more clients -- deliberately not a meal plan, so
// there's no date or schedule. Returns the error rather than throwing it,
// since production hides the text of errors thrown from server actions.
export async function sendMealSuggestion(
  clientIds: string[],
  formData: FormData
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const text = (key: string) => String(formData.get(key) ?? "").trim() || null;

  const title = text("title");
  if (!title) return { error: "Give the meal idea a name." };
  const recipientIds = [...new Set(clientIds)];
  if (recipientIds.length === 0) return { error: "Pick at least one client." };
  const mealType = text("meal_type");
  if (mealType && !MEAL_TYPES.some((m) => m.value === mealType)) {
    return { error: "Pick a meal from the list." };
  }

  const macros: Record<string, number | null> = {};
  for (const key of ["calories", "protein_g", "carbs_g", "fat_g"]) {
    const raw = text(key);
    const value = raw ? Number(raw) : null;
    if (value != null && (!Number.isFinite(value) || value < 0)) {
      return { error: "Numbers can't be negative." };
    }
    macros[key] = value;
  }

  // One insert, so either everyone picked gets it or nobody does.
  const { error } = await supabase.from("meal_suggestions").insert(
    recipientIds.map((client_id) => ({
      client_id,
      title,
      meal_type: mealType,
      details: text("details"),
      note: text("note"),
      ...macros,
    }))
  );
  if (error) return { error: error.message };

  try {
    const { data: clients } = await supabase
      .from("clients")
      .select("user_id")
      .in("id", recipientIds)
      .not("user_id", "is", null);
    const admin = createAdminClient();
    await Promise.all(
      (clients ?? []).map((c) =>
        sendPushToUser(admin, c.user_id, {
          title: "A meal idea from Mickey 💡",
          body: title,
          url: "/client/nutrition",
        })
      )
    );
  } catch (pushError) {
    console.error("Failed to send meal suggestion push", pushError);
  }

  for (const id of recipientIds) revalidatePath(`/coach/clients/${id}`);
  revalidatePath("/coach/meal-ideas");
  return {};
}

export async function deleteMealSuggestion(clientId: string, suggestionId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("meal_suggestions").delete().eq("id", suggestionId);
  if (error) throw new Error(error.message);
  revalidatePath(`/coach/clients/${clientId}`);
}
