"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyClient } from "@/lib/current-client";
import {
  adjustFreeRemainingForSwitch,
  effectiveFreeRemaining,
  isLateCancellation,
  lateCancellationFeeAmount,
  LATE_CANCEL_WINDOW_DAYS,
} from "@/lib/cancellation";
import { BUSINESS_TIMEZONE, convertWallTime, toDateString, nowInBusinessTz } from "@/lib/timezone";
import { CALL_DURATION_MINUTES, VIDEO_SESSION_RATE } from "@/lib/video-session";
import { clientHasOverdueBalance } from "@/lib/payment-status";
import { cadenceMatchesWeek, formatTimeOfDay } from "@/lib/schedule";
import { sendNewRequestEmail, sendSessionCancelledByClientEmail } from "@/lib/email";
import { getCoachEmail, getCoachUserId } from "@/lib/coach";
import { sendPushToUser } from "@/lib/push";
import type { PaymentSchedule, SessionEntry } from "@/lib/types";
import { isClientTheme, type ClientTheme } from "@/lib/theme";
import { parseHabitDetailsFormData } from "@/lib/habits";
import { scaledNutrition } from "@/lib/recipes";
import { foodUnitSize, formatFoodQuantity, isFoodUnit, scaledFoodNutrition } from "@/lib/food-items";
import { searchExternalFoods, fetchOpenFoodFactsByBarcode } from "@/lib/food-lookup";
import type { FoodItem, MealSuggestion } from "@/lib/types";

const REQUEST_TYPE_LABEL: Record<string, string> = {
  session: "in-person session",
  checkin_call: "check-in call",
  video_session: "video session",
};

export async function logCheckin(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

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
    client_id: me.id,
    date,
    sleep: sleep || null,
    water: water || null,
    food: food || null,
    energy: energy || null,
    mood: mood || null,
    notes: notes || null,
    logged_by: "client",
  });

  if (error) throw new Error(error.message);

  revalidatePath("/client/dashboard");
  redirect("/client/dashboard");
}

export async function logActivity(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const date = String(formData.get("date") ?? "");
  const type = String(formData.get("type") ?? "");
  const duration = String(formData.get("duration") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!date || !type) throw new Error("Date and type are required.");

  // Uploaded client-side straight to Storage before this action runs (see
  // LogActivityForm) -- see addNutritionLog above for why.
  const photoPath = String(formData.get("photo_path") ?? "").trim() || null;

  // Optional -- lets a structured activity (a class with real exercises,
  // say) carry enough for the coach to later turn it into a program day.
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
    client_id: me.id,
    date,
    type,
    duration: duration || null,
    notes: notes || null,
    logged_by: "client",
    photo_path: photoPath,
    entries,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/client/activity");
  revalidatePath("/client/dashboard");
}

// A workout the client did entirely on her own -- no prescribed program day
// behind it, just a blank template she fills in herself (exercise, sets,
// reps, weight). Lands in the same `sessions` table as coached/program
// sessions with session_type "freestyle" and coached: false, so it shows up
// as a "Solo workout" in History and feeds the exercise weight trends/PRs on
// Progress for free, same as any other logged session.
export async function logFreestyleWorkout(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const date = String(formData.get("date") ?? "");
  const day_label = String(formData.get("day_label") ?? "").trim() || "Workout";
  const day_notes = String(formData.get("day_notes") ?? "").trim();

  if (!date) throw new Error("Date is required.");

  const exercises = formData.getAll("exercise") as string[];
  const sets = formData.getAll("sets") as string[];
  const reps = formData.getAll("reps") as string[];
  const weights = formData.getAll("weight") as string[];

  const entries: SessionEntry[] = exercises
    .map((exercise, i) => ({
      exercise: exercise?.trim() ?? "",
      sets: sets[i] ?? "",
      reps: reps[i] ?? "",
      weight: weights[i] ?? "",
    }))
    .filter((e) => e.exercise);

  if (entries.length === 0) throw new Error("Add at least one exercise.");

  const { error } = await supabase.from("sessions").insert({
    client_id: me.id,
    day_label,
    date,
    entries,
    day_notes: day_notes || null,
    logged_by: "client",
    session_type: "freestyle",
    coached: false,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/client/activity");
  revalidatePath("/client/dashboard");
  revalidatePath("/client/progress");
  revalidatePath("/client/history");
  redirect("/client/activity");
}

export async function submitServiceCheckin(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const date = String(formData.get("date") ?? "");
  const satisfactionRaw = String(formData.get("satisfaction") ?? "");
  const what_working = String(formData.get("what_working") ?? "").trim();
  const what_would_help = String(formData.get("what_would_help") ?? "").trim();
  const anything_else = String(formData.get("anything_else") ?? "").trim();
  const testimonial_consent = formData.get("testimonial_consent") === "on";

  if (!date) throw new Error("Date is required.");

  const { error } = await supabase.from("service_checkins").insert({
    client_id: me.id,
    date,
    satisfaction: satisfactionRaw ? Number(satisfactionRaw) : null,
    what_working: what_working || null,
    what_would_help: what_would_help || null,
    anything_else: anything_else || null,
    testimonial_consent,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/client/documents");
  revalidatePath("/client/dashboard");
  redirect("/client/documents");
}

export async function addProgressPhoto(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const date = String(formData.get("date") ?? "");
  const angle = String(formData.get("angle") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim();
  if (!date) throw new Error("Date is required.");

  // Uploaded client-side straight to Storage before this action runs (see
  // ProgressPhotoForm) -- see addNutritionLog above for why.
  const photoPath = String(formData.get("photo_path") ?? "").trim();
  if (!photoPath) throw new Error("A photo is required.");

  const supabase = await createClient();

  const { error } = await supabase.from("client_progress_photos").insert({
    client_id: me.id,
    date,
    angle,
    photo_path: photoPath,
    notes: notes || null,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/client/progress");
}

export async function deleteProgressPhoto(photoId: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_progress_photos")
    .delete()
    .eq("id", photoId)
    .eq("client_id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/progress");
}

function toMinutes(t: string): number {
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

// True if [aStart, aStart+aDur) overlaps [bStart, bStart+bDur) at all --
// used everywhere a booking used to only ever check its exact starting
// minute, which let a longer session get double-booked into any of the
// slots after its start.
function overlaps(aStart: string, aDur: number, bStart: string, bDur: number): boolean {
  const aS = toMinutes(aStart);
  const bS = toMinutes(bStart);
  return aS < bS + bDur && bS < aS + aDur;
}

export async function submitRequest(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const preferred_date = String(formData.get("preferred_date") ?? "");
  const preferred_time = String(formData.get("preferred_time") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim();
  const reschedule_from_date =
    String(formData.get("reschedule_from_date") ?? "").trim() || null;
  const requestTypeRaw = String(formData.get("request_type") ?? "session");
  const request_type =
    requestTypeRaw === "checkin_call" || requestTypeRaw === "video_session"
      ? requestTypeRaw
      : "session";

  const backTo = (error: string) => {
    const params = new URLSearchParams({ error });
    if (reschedule_from_date) params.set("reschedule_from", reschedule_from_date);
    const base =
      request_type === "checkin_call"
        ? "/client/checkin-call"
        : request_type === "video_session"
          ? "/client/video-session"
          : "/client/request";
    return `${base}?${params.toString()}`;
  };

  if (request_type === "video_session" && !me.video_sessions_enabled) {
    redirect(backTo("Video sessions aren't enabled on your profile -- ask Mickey."));
  }

  // Belt-and-suspenders: the request pages already hide this form behind
  // an overdue balance, but the action itself has to enforce it too since
  // a form POST doesn't go through page rendering.
  if (await clientHasOverdueBalance(supabase, me.id, toDateString(nowInBusinessTz()))) {
    redirect(backTo("You have an outstanding balance -- new requests are disabled until it's paid."));
  }

  if (!preferred_date) {
    redirect(backTo("Preferred date is required."));
  }

  // Anything below can fail for reasons entirely outside the client's
  // control (a day Mickey just blocked, a slot someone else just took) --
  // this should land back on a friendly inline message, never a crash.
  try {
    // Everything the client typed is in their own timezone; everything
    // stored and checked against (blocked dates, availability windows,
    // other clients' schedules) is business-tz wall-clock time -- convert
    // once here so the rest of this function never has to think about it
    // again. May shift the calendar date near midnight for a client far
    // from the business timezone.
    const clientTz = me.timezone || BUSINESS_TIMEZONE;
    let businessDate = preferred_date;
    let businessTime = preferred_time;
    if (preferred_time && clientTz !== BUSINESS_TIMEZONE) {
      const converted = convertWallTime(
        preferred_date,
        preferred_time,
        clientTz,
        BUSINESS_TIMEZONE
      );
      businessDate = converted.date;
      businessTime = converted.time;
    }

    const dayOfWeek = new Date(`${businessDate}T00:00:00Z`).getUTCDay();

    const { data: blockedRows } = await supabase
      .from("coach_blocked_dates")
      .select("start_time, end_time")
      .eq("blocked_date", businessDate);
    for (const b of blockedRows ?? []) {
      if (!b.start_time || !b.end_time) {
        throw new Error(
          "Mickey isn't available that day — please choose a different date."
        );
      }
      if (
        businessTime &&
        businessTime >= b.start_time.slice(0, 5) &&
        businessTime < b.end_time.slice(0, 5)
      ) {
        throw new Error(
          "That time is unavailable — please choose a different time."
        );
      }
    }

    const { data: availability } = await supabase
      .from("coach_availability")
      .select("start_time, end_time")
      .eq("day_of_week", dayOfWeek);
    const { count: anyAvailabilitySet } = await supabase
      .from("coach_availability")
      .select("id", { count: "exact", head: true });

    if ((anyAvailabilitySet ?? 0) > 0) {
      if (!availability || availability.length === 0) {
        throw new Error(
          "Mickey isn't available on that day of the week — please choose a different date."
        );
      }
      if (businessTime) {
        const withinWindow = availability.some(
          (a) =>
            businessTime! >= a.start_time.slice(0, 5) &&
            businessTime! < a.end_time.slice(0, 5)
        );
        if (!withinWindow) {
          throw new Error(
            "That time is outside Mickey's available hours that day — please choose a different time."
          );
        }
      }
    }

    // A session request books for however long this client's own
    // arrangement normally runs (30 minutes for a negotiated exception
    // like Sandra, 60 otherwise) -- never a client-facing choice. Calls
    // are always the fixed call length.
    let durationMinutes = CALL_DURATION_MINUTES;
    if (request_type === "session") {
      const { data: myActiveSchedule } = await supabase
        .from("client_schedules")
        .select("duration_minutes")
        .eq("client_id", me.id)
        .eq("active", true)
        .limit(1)
        .maybeSingle();
      durationMinutes = myActiveSchedule?.duration_minutes ?? 60;
    }

    // A recurring or already-confirmed one-off session belonging to
    // another client isn't visible under this client's own RLS session,
    // so this narrow cross-client read needs the service role -- it only
    // checks for an overlap, never exposes another client's details back
    // to the requester. Checks the full span each booking actually
    // occupies, not just whether it starts at the same minute.
    if (businessTime) {
      const admin = createAdminClient();
      const { data: sameDaySchedules } = await admin
        .from("client_schedules")
        .select("time_of_day, duration_minutes, cadence, anchor_date")
        .eq("day_of_week", dayOfWeek)
        .eq("active", true);
      const recurringConflict = (sameDaySchedules ?? [])
        .filter((s) => cadenceMatchesWeek(s.anchor_date, s.cadence, businessDate))
        .some((s) => overlaps(businessTime!, durationMinutes, s.time_of_day, s.duration_minutes));

      const { data: oneOffScheduled } = await admin
        .from("session_occurrences")
        .select("notes, duration_minutes")
        .eq("occurrence_date", businessDate)
        .eq("status", "scheduled");
      const oneOffTimeTaken = (oneOffScheduled ?? []).some((o) => {
        const match = o.notes?.match(/Confirmed request — (\d{2}:\d{2})/);
        if (!match) return false;
        return overlaps(businessTime!, durationMinutes, match[1], o.duration_minutes);
      });

      if (recurringConflict || oneOffTimeTaken) {
        throw new Error("That time is already taken — please choose a different time.");
      }
    }

    const { data: newRequest, error } = await supabase
      .from("requests")
      .insert({
        client_id: me.id,
        preferred_date: businessDate,
        preferred_time: businessTime || null,
        note: note || null,
        reschedule_from_date,
        request_type,
        duration_minutes: durationMinutes,
        status: "pending",
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);

    // A video session isn't invoiced after the fact like a normal session
    // -- it's paid up front, and the coach only confirms the timeslot once
    // that balance is marked paid. The RLS policy backing this insert
    // pins kind/amount/request_id so a client can't create anything else
    // through this path.
    if (request_type === "video_session") {
      const { error: paymentError } = await supabase.from("payments").insert({
        client_id: me.id,
        description: `Video session — ${businessDate}${businessTime ? ` at ${businessTime}` : ""}`,
        amount: VIDEO_SESSION_RATE,
        due_date: businessDate,
        kind: "session",
        request_id: newRequest.id,
      });
      if (paymentError) throw new Error(paymentError.message);
    }

    // Nothing else notified the coach that this even happened -- without
    // this, a request just sits quietly until she happens to open the
    // Schedule page to the right week. A failure here shouldn't undo an
    // otherwise-successful request, so it's logged rather than thrown.
    try {
      const admin = createAdminClient();
      const whenText = businessTime
        ? `${businessDate} at ${formatTimeOfDay(businessTime)}`
        : `${businessDate} — no specific time given yet`;
      const [to, coachUserId] = await Promise.all([
        getCoachEmail(admin),
        getCoachUserId(admin),
      ]);
      if (to) {
        await sendNewRequestEmail(
          to,
          me.name,
          REQUEST_TYPE_LABEL[request_type] ?? "session",
          whenText,
          note || null,
          reschedule_from_date
        );
      }
      if (coachUserId) {
        await sendPushToUser(admin, coachUserId, {
          title: reschedule_from_date
            ? `${me.name} wants to reschedule`
            : `New request from ${me.name}`,
          body: whenText,
          url: "/coach/activity",
        });
      }
    } catch (emailError) {
      console.error("Failed to send new-request notification", emailError);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong.";
    redirect(backTo(message));
  }

  revalidatePath("/client/dashboard");
  revalidatePath("/client/schedule");
  redirect("/client/dashboard");
}

// A lightweight "let Mickey know I'd like to try this" ping for a shared
// class/workshop -- not a time-slot booking (no availability/conflict
// checks apply, the time is already blocked on her calendar by the event
// itself), just a signal she follows up on herself. Reuses the requests
// table/inbox rather than a new mechanism, with request_type =
// 'class_interest' keeping it out of the actual scheduling flow
// (setRequestStatus skips the session-booking side effects for it).
export async function submitClassInterest(eventId: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const admin = createAdminClient();
  const { data: event } = await admin
    .from("coach_events")
    .select("id, kind, title, event_date, start_time, visible_to_clients")
    .eq("id", eventId)
    .eq("visible_to_clients", true)
    .maybeSingle();
  if (!event) throw new Error("That class or workshop isn't available.");

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("requests")
    .select("id")
    .eq("client_id", me.id)
    .eq("event_id", eventId)
    .in("status", ["pending", "confirmed"])
    .maybeSingle();
  if (existing) return;

  const { error } = await supabase.from("requests").insert({
    client_id: me.id,
    event_id: eventId,
    request_type: "class_interest",
    preferred_date: event.event_date,
    preferred_time: event.start_time,
    note: `Interested in ${event.kind === "workshop" ? "workshop" : "class"}: ${event.title}`,
  });
  if (error) throw new Error(error.message);

  try {
    const whenText = `${event.event_date} at ${formatTimeOfDay(event.start_time)}`;
    const [to, coachUserId] = await Promise.all([getCoachEmail(admin), getCoachUserId(admin)]);
    if (to) {
      await sendNewRequestEmail(
        to,
        me.name,
        `${event.kind === "workshop" ? "workshop" : "class"} spot — ${event.title}`,
        whenText,
        null,
        null
      );
    }
    if (coachUserId) {
      await sendPushToUser(admin, coachUserId, {
        title: `${me.name} is interested in ${event.title}`,
        body: whenText,
        url: "/coach/activity",
      });
    }
  } catch (notifyError) {
    console.error("Failed to send class-interest notification", notifyError);
  }

  revalidatePath("/client/schedule");
}

// Requests has no client-facing update policy (only coach: full access,
// client: insert own) -- everything below runs through the admin client,
// same reasoning as the cross-client conflict check in submitRequest.
// The .eq("client_id", me.id) and .eq("status", "countered") guards on
// the initial read are what keep this scoped to the caller's own,
// still-open counter-offer even though the write itself bypasses RLS.
export async function respondToCounteredRequest(
  requestId: string,
  decision: "accept" | "decline"
) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const admin = createAdminClient();
  const { data: request, error } = await admin
    .from("requests")
    .select(
      "countered_date, countered_time, reschedule_from_date, request_type, duration_minutes"
    )
    .eq("id", requestId)
    .eq("client_id", me.id)
    .eq("status", "countered")
    .single();
  if (error || !request || !request.countered_date) {
    throw new Error("That proposed time is no longer available.");
  }

  if (decision === "decline") {
    const { error: updateError } = await admin
      .from("requests")
      .update({ status: "declined" })
      .eq("id", requestId);
    if (updateError) throw new Error(updateError.message);
  } else {
    const { error: updateError } = await admin
      .from("requests")
      .update({
        status: "confirmed",
        preferred_date: request.countered_date,
        preferred_time: request.countered_time,
      })
      .eq("id", requestId);
    if (updateError) throw new Error(updateError.message);

    if (request.reschedule_from_date) {
      const { error: originalError } = await admin
        .from("session_occurrences")
        .upsert(
          {
            client_id: me.id,
            occurrence_date: request.reschedule_from_date,
            status: "rescheduled",
            rescheduled_to_date: request.countered_date,
          },
          { onConflict: "client_id,occurrence_date" }
        );
      if (originalError) throw new Error(originalError.message);
    }

    const { error: occurrenceError } = await admin
      .from("session_occurrences")
      .upsert(
        {
          client_id: me.id,
          occurrence_date: request.countered_date,
          status: "scheduled",
          notes: request.countered_time
            ? `Confirmed request — ${request.countered_time}`
            : "Confirmed request",
          is_video_session: request.request_type === "video_session",
          duration_minutes: request.duration_minutes,
        },
        { onConflict: "client_id,occurrence_date" }
      );
    if (occurrenceError) throw new Error(occurrenceError.message);
  }

  revalidatePath("/client/dashboard");
  revalidatePath("/client/schedule");
  revalidatePath("/coach/schedule");
  revalidatePath(`/coach/clients/${me.id}`);
}

export async function cancelMySession(
  clientScheduleId: string | null,
  occurrenceDate: string,
  timeOfDay: string | null
) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  // A one-off confirmed request has no recurring schedule (and often no
  // stored time), so lateness can only be judged when we actually have a
  // time to check against -- otherwise it's just a plain cancel.
  const late = timeOfDay ? isLateCancellation(occurrenceDate, timeOfDay) : false;
  const status = late ? "late_cancelled" : "cancelled";

  // Free-cancellation accounting must only ever run once per actual late
  // cancellation -- this upsert is otherwise idempotent (same status wins
  // on a resubmit), but decrementing a stored counter is not, so check the
  // prior state before touching anything.
  const { data: existingOccurrence } = await supabase
    .from("session_occurrences")
    .select("status")
    .eq("client_id", me.id)
    .eq("occurrence_date", occurrenceDate)
    .maybeSingle();
  const isNewLateCancellation = late && existingOccurrence?.status !== "late_cancelled";

  let priorLateCancellationCount = 0;
  if (isNewLateCancellation) {
    const windowCutoff = new Date();
    windowCutoff.setUTCDate(windowCutoff.getUTCDate() - LATE_CANCEL_WINDOW_DAYS);
    const { count } = await supabase
      .from("session_occurrences")
      .select("id", { count: "exact", head: true })
      .eq("client_id", me.id)
      .eq("status", "late_cancelled")
      .gte("occurrence_date", windowCutoff.toISOString().slice(0, 10));
    priorLateCancellationCount = count ?? 0;
  }

  const { data: occurrence, error } = await supabase
    .from("session_occurrences")
    .upsert(
      {
        client_id: me.id,
        ...(clientScheduleId ? { client_schedule_id: clientScheduleId } : {}),
        occurrence_date: occurrenceDate,
        status,
        cancelled_by: "client",
      },
      { onConflict: "client_id,occurrence_date" }
    )
    .select("id")
    .single();

  if (error) throw new Error(error.message);

  let feeApplied: number | null = null;
  if (isNewLateCancellation && !me.pro_bono) {
    const remaining = effectiveFreeRemaining(
      me.late_cancel_free_remaining,
      priorLateCancellationCount > 0,
      me.payment_schedule
    );

    if (remaining > 0) {
      const { error: remainingError } = await supabase
        .from("clients")
        .update({ late_cancel_free_remaining: remaining - 1 })
        .eq("id", me.id);
      if (remainingError) throw new Error(remainingError.message);
    } else {
      feeApplied = lateCancellationFeeAmount(me.payment_schedule);
      const { error: feeError } = await supabase.from("payments").insert({
        client_id: me.id,
        description: "Late cancellation fee",
        amount: feeApplied,
        due_date: new Date().toISOString().slice(0, 10),
        kind: "late_cancellation_fee",
        session_occurrence_id: occurrence.id,
      });
      if (feeError) throw new Error(feeError.message);

      const { error: remainingError } = await supabase
        .from("clients")
        .update({ late_cancel_free_remaining: 0 })
        .eq("id", me.id);
      if (remainingError) throw new Error(remainingError.message);
    }
  }

  // Nothing told the coach a client cancelled right in the app before this
  // -- it just sat there until she happened to check. A failure here
  // shouldn't undo an otherwise-successful cancellation.
  try {
    const admin = createAdminClient();
    const whenText = timeOfDay
      ? `${occurrenceDate} at ${formatTimeOfDay(timeOfDay)}`
      : occurrenceDate;
    const [coachEmail, coachUserId] = await Promise.all([
      getCoachEmail(admin),
      getCoachUserId(admin),
    ]);
    if (coachEmail) {
      await sendSessionCancelledByClientEmail(
        coachEmail,
        me.name,
        whenText,
        late,
        feeApplied
      );
    }
    if (coachUserId) {
      await sendPushToUser(admin, coachUserId, {
        title: `${me.name} cancelled`,
        body: whenText,
        url: "/coach/activity",
      });
    }
  } catch (notifyError) {
    console.error("Failed to send cancellation notification", notifyError);
  }

  revalidatePath("/client/schedule");
  revalidatePath("/client/dashboard");
}

export async function acknowledgeDocument(
  documentId: string,
  documentVersion: number,
  requiresSignature: boolean,
  formData: FormData
) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const signedName = String(formData.get("signed_name") ?? "").trim();

  if (requiresSignature && !signedName) {
    throw new Error("Type your full legal name to sign this document.");
  }

  const supabase = await createClient();

  const { error } = await supabase.from("client_document_acknowledgments").upsert(
    {
      client_id: me.id,
      document_id: documentId,
      document_version: documentVersion,
      signed_name: requiresSignature ? signedName : null,
    },
    { onConflict: "client_id,document_id,document_version" }
  );

  if (error) throw new Error(error.message);

  revalidatePath("/client/documents");
  revalidatePath("/client/dashboard");
  revalidatePath("/client/community");
}

export async function switchPaymentSchedule(
  newSchedule: PaymentSchedule,
  formData: FormData
) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");
  if (me.payment_schedule === newSchedule) return;

  const signedName = String(formData.get("signed_name") ?? "").trim();
  if (!signedName) {
    throw new Error("Type your full legal name to confirm the switch.");
  }

  const supabase = await createClient();

  const documentKey =
    newSchedule === "monthly" ? "monthly_plan_terms" : "payg_plan_terms";

  const { data: doc, error: docError } = await supabase
    .from("legal_documents")
    .select("id, version")
    .eq("key", documentKey)
    .single();
  if (docError || !doc) throw new Error("Could not load the plan terms.");

  const { error: ackError } = await supabase
    .from("client_document_acknowledgments")
    .upsert(
      {
        client_id: me.id,
        document_id: doc.id,
        document_version: doc.version,
        signed_name: signedName,
      },
      { onConflict: "client_id,document_id,document_version" }
    );
  if (ackError) throw new Error(ackError.message);

  // Free-cancellation accounting carries across the switch, asymmetrically
  // -- see adjustFreeRemainingForSwitch. Only matters if there's an active
  // cycle (a late cancellation within the rolling window); otherwise
  // there's nothing banked to forfeit or protect.
  const windowCutoff = new Date();
  windowCutoff.setUTCDate(windowCutoff.getUTCDate() - LATE_CANCEL_WINDOW_DAYS);
  const { count: priorLateCancellationCount } = await supabase
    .from("session_occurrences")
    .select("id", { count: "exact", head: true })
    .eq("client_id", me.id)
    .eq("status", "late_cancelled")
    .gte("occurrence_date", windowCutoff.toISOString().slice(0, 10));

  const currentRemaining = effectiveFreeRemaining(
    me.late_cancel_free_remaining,
    (priorLateCancellationCount ?? 0) > 0,
    me.payment_schedule
  );
  const newRemaining = adjustFreeRemainingForSwitch(
    currentRemaining,
    me.payment_schedule,
    newSchedule
  );

  const { error } = await supabase
    .from("clients")
    .update({ payment_schedule: newSchedule, late_cancel_free_remaining: newRemaining })
    .eq("id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/plan");
  revalidatePath("/client/dashboard");
}

function checked(formData: FormData, name: string): boolean {
  return formData.get(name) === "on";
}

function textOrNull(formData: FormData, name: string): string | null {
  const v = String(formData.get(name) ?? "").trim();
  return v || null;
}

function scaleOrNull(formData: FormData, name: string): number | null {
  const v = String(formData.get(name) ?? "").trim();
  return v ? Number(v) : null;
}

export async function submitClientIntake(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const painType = formData.getAll("pain_type").map(String);

  const { error } = await supabase.from("client_intake").upsert(
    {
      client_id: me.id,
      why_here: textOrNull(formData, "why_here"),
      why_worthwhile: textOrNull(formData, "why_worthwhile"),

      fall_past_year: checked(formData, "fall_past_year"),
      near_fall: checked(formData, "near_fall"),
      fear_of_falling: checked(formData, "fear_of_falling"),
      balance_notes: textOrNull(formData, "balance_notes"),

      osteoporosis: checked(formData, "osteoporosis"),
      joint_replacement: checked(formData, "joint_replacement"),
      arthritis: checked(formData, "arthritis"),
      hypermobility: checked(formData, "hypermobility"),
      pots_dysautonomia: checked(formData, "pots_dysautonomia"),
      mcas: checked(formData, "mcas"),
      autoimmune_condition: checked(formData, "autoimmune_condition"),
      bones_notes: textOrNull(formData, "bones_notes"),

      medications: textOrNull(formData, "medications"),
      doctor_name: textOrNull(formData, "doctor_name"),
      medical_clearance: textOrNull(formData, "medical_clearance"),

      lives_alone: checked(formData, "lives_alone"),
      drives_self: checked(formData, "drives_self"),
      stairs_daily: checked(formData, "stairs_daily"),
      day_to_day_notes: textOrNull(formData, "day_to_day_notes"),

      pain_location: textOrNull(formData, "pain_location"),
      pain_duration: textOrNull(formData, "pain_duration"),
      pain_better: textOrNull(formData, "pain_better"),
      pain_worse: textOrNull(formData, "pain_worse"),
      pain_type: painType.length > 0 ? painType : null,

      energy_scale: scaleOrNull(formData, "energy_scale"),
      sleep_scale: scaleOrNull(formData, "sleep_scale"),
      stress_scale: scaleOrNull(formData, "stress_scale"),
      confidence_scale: scaleOrNull(formData, "confidence_scale"),

      nutrition_relationship: textOrNull(formData, "nutrition_relationship"),
      nutrition_notes: textOrNull(formData, "nutrition_notes"),

      support_system: textOrNull(formData, "support_system"),
      competing_demands: textOrNull(formData, "competing_demands"),

      fitness_level: textOrNull(formData, "fitness_level"),
      body_satisfaction_scale: scaleOrNull(formData, "body_satisfaction_scale"),
      strong_areas: textOrNull(formData, "strong_areas"),
      injuries_limitations: textOrNull(formData, "injuries_limitations"),

      heart_condition: checked(formData, "heart_condition"),
      high_blood_pressure: checked(formData, "high_blood_pressure"),
      diabetes: checked(formData, "diabetes"),
      thyroid_condition: checked(formData, "thyroid_condition"),
      joint_issues: checked(formData, "joint_issues"),
      asthma: checked(formData, "asthma"),
      anxiety_depression: checked(formData, "anxiety_depression"),
      eating_disorder_history: checked(formData, "eating_disorder_history"),
      pregnancy_postpartum: checked(formData, "pregnancy_postpartum"),

      goal_change_description: textOrNull(formData, "goal_change_description"),
      goal_success_3_months: textOrNull(formData, "goal_success_3_months"),
      goal_held_back_before: textOrNull(formData, "goal_held_back_before"),
      goal_importance_scale: scaleOrNull(formData, "goal_importance_scale"),
      confidence_to_change_scale: scaleOrNull(
        formData,
        "confidence_to_change_scale"
      ),

      foods_loved: textOrNull(formData, "foods_loved"),
      foods_scary: textOrNull(formData, "foods_scary"),
      diet_history: textOrNull(formData, "diet_history"),
      food_stress_scale: scaleOrNull(formData, "food_stress_scale"),

      average_sleep_hours: textOrNull(formData, "average_sleep_hours"),
      sleep_duration_pattern: textOrNull(formData, "sleep_duration_pattern"),
      stress_sources: textOrNull(formData, "stress_sources"),
      stress_coping: textOrNull(formData, "stress_coping"),

      coaching_style: textOrNull(formData, "coaching_style"),
      feedback_style: textOrNull(formData, "feedback_style"),
      contact_method: textOrNull(formData, "contact_method"),
      checkin_frequency: textOrNull(formData, "checkin_frequency"),
      accountability_style: textOrNull(formData, "accountability_style"),
      past_coach_what_didnt_work: textOrNull(
        formData,
        "past_coach_what_didnt_work"
      ),

      anything_else: textOrNull(formData, "anything_else"),
      referral_source: textOrNull(formData, "referral_source"),

      submitted_at: new Date().toISOString(),
    },
    { onConflict: "client_id" }
  );

  if (error) throw new Error(error.message);

  // Saved on its own so that before migration 0155 has run (PGRST204, unknown
  // column) nobody loses the whole form. Any other failure has to surface --
  // otherwise an old "none" could quietly outlive a new allergy.
  const { error: allergyError } = await supabase
    .from("client_intake")
    .update({ food_allergies: textOrNull(formData, "food_allergies") })
    .eq("client_id", me.id);
  if (allergyError && allergyError.code !== "PGRST204") throw new Error(allergyError.message);

  // The Profile tab's primary/secondary goal fields are separate free-text
  // fields the coach fills in by hand -- nothing ever copied the intake's
  // own goal answers into them, so they stayed blank even after a client
  // filled out a full intake. Backfill only what's still empty, so this
  // never overwrites something the coach already wrote.
  const goalChangeDescription = textOrNull(formData, "goal_change_description");
  const goalSuccess3Months = textOrNull(formData, "goal_success_3_months");
  if (goalChangeDescription || goalSuccess3Months) {
    const { data: currentClient } = await supabase
      .from("clients")
      .select("primary_goal, secondary_goal")
      .eq("id", me.id)
      .single();

    const goalUpdate: Record<string, string> = {};
    if (!currentClient?.primary_goal && goalChangeDescription) {
      goalUpdate.primary_goal = goalChangeDescription;
    }
    if (!currentClient?.secondary_goal && goalSuccess3Months) {
      goalUpdate.secondary_goal = goalSuccess3Months;
    }
    if (Object.keys(goalUpdate).length > 0) {
      await supabase.from("clients").update(goalUpdate).eq("id", me.id);
    }
  }

  revalidatePath("/client/dashboard");
  redirect("/client/dashboard");
}

export async function submitClientProfile(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const textOrNull = (name: string) => {
    const v = String(formData.get(name) ?? "").trim();
    return v || null;
  };

  const name = textOrNull("name");
  if (!name) throw new Error("Name is required.");
  const timezone = textOrNull("timezone") ?? "America/Chicago";
  const languageRaw = textOrNull("language");
  const language = languageRaw === "es" ? "es" : "en";

  const { error } = await supabase
    .from("clients")
    .update({
      name,
      preferred_name: textOrNull("preferred_name"),
      date_of_birth: textOrNull("date_of_birth"),
      phone: textOrNull("phone"),
      email: textOrNull("email"),
      emergency_contact_name: textOrNull("emergency_contact_name"),
      emergency_contact_phone: textOrNull("emergency_contact_phone"),
      physician_name: textOrNull("physician_name"),
      physician_phone: textOrNull("physician_phone"),
      timezone,
      language,
      profile_completed_at: me.profile_completed_at ?? new Date().toISOString(),
    })
    .eq("id", me.id);

  if (error) throw new Error(error.message);

  revalidatePath("/client/dashboard");
  redirect("/client/dashboard");
}

export async function updateMyTheme(theme: ClientTheme) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");
  if (!isClientTheme(theme)) throw new Error("Not a valid color scheme.");

  const supabase = await createClient();
  const { error } = await supabase.from("clients").update({ theme }).eq("id", me.id);
  if (error) throw new Error(error.message);

  // Every client route reads the theme from the shared layout, so a
  // layout-level revalidate is enough to repaint everywhere at once.
  revalidatePath("/client", "layout");
}

const NOTIFICATION_PREFERENCE_COLUMNS = [
  "notify_announcements",
  "notify_streaks",
  "notify_tracking_reminders",
] as const;
type NotificationPreferenceColumn = (typeof NOTIFICATION_PREFERENCE_COLUMNS)[number];

// Session reminders and emergency broadcasts are deliberately not settable
// here -- there's no column for either, so there's nothing a client could
// pass that would turn them off.
export async function updateNotificationPreference(
  column: NotificationPreferenceColumn,
  value: boolean
) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");
  if (!NOTIFICATION_PREFERENCE_COLUMNS.includes(column)) {
    throw new Error("Not a valid notification preference.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update({ [column]: value })
    .eq("id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/settings");
}

export async function submitMinorConsent(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const textOrNull = (name: string) => {
    const v = String(formData.get(name) ?? "").trim();
    return v || null;
  };

  const guardianSignature = textOrNull("guardian_signature_name");
  const consented = formData.get("consent") === "on";
  if (!consented || !guardianSignature) {
    throw new Error(
      "A parent/guardian must check the consent box and type their name to sign."
    );
  }

  const minorAgeRaw = textOrNull("minor_age");

  const { error } = await supabase.from("client_minor_consent").upsert(
    {
      client_id: me.id,
      minor_full_name: textOrNull("minor_full_name"),
      minor_date_of_birth: textOrNull("minor_date_of_birth"),
      minor_age: minorAgeRaw ? Number(minorAgeRaw) : null,
      minor_grade: textOrNull("minor_grade"),
      minor_sports: textOrNull("minor_sports"),
      guardian_full_name: textOrNull("guardian_full_name"),
      guardian_phone: textOrNull("guardian_phone"),
      guardian_email: textOrNull("guardian_email"),
      guardian_relationship: textOrNull("guardian_relationship"),
      guardian_update_preference: textOrNull("guardian_update_preference"),
      emergency_contact_name: textOrNull("emergency_contact_name"),
      emergency_contact_relationship: textOrNull("emergency_contact_relationship"),
      emergency_contact_phone: textOrNull("emergency_contact_phone"),
      physician_name: textOrNull("physician_name"),
      physician_phone: textOrNull("physician_phone"),
      diagnosis_treatment: textOrNull("diagnosis_treatment"),
      other_conditions_meds_allergies: textOrNull("other_conditions_meds_allergies"),
      athletic_training_clearance: textOrNull("athletic_training_clearance"),
      guardian_signature_name: guardianSignature,
      signed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "client_id" }
  );

  if (error) throw new Error(error.message);

  revalidatePath("/client/documents");
  revalidatePath("/client/dashboard");
  revalidatePath("/client/minor-consent");
  redirect("/client/documents");
}

export async function setProgramExerciseSwap(
  programDayExerciseId: string,
  substituteExerciseId: string | null
) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  // A sets override can coexist on the same override row -- read it first
  // so un-swapping (substituteExerciseId: null) doesn't also deactivate an
  // unrelated sets adjustment sharing this row.
  const { data: existing } = await supabase
    .from("client_program_overrides")
    .select("sets_override")
    .eq("client_id", me.id)
    .eq("program_day_exercise_id", programDayExerciseId)
    .maybeSingle();

  // The DB trigger enforces that substituteExerciseId can only ever be
  // this exercise's own designated regress_to/progress_to target (or
  // null, to revert to the prescribed movement) -- this isn't a free
  // swap to any exercise in the library.
  const { error } = await supabase.from("client_program_overrides").upsert(
    {
      client_id: me.id,
      program_day_exercise_id: programDayExerciseId,
      substitute_exercise_id: substituteExerciseId,
      edited_by: "client",
      active: substituteExerciseId !== null || !!existing?.sets_override,
    },
    { onConflict: "client_id,program_day_exercise_id" }
  );

  if (error) throw new Error(error.message);

  revalidatePath("/client/program");
}

export async function setProgramExerciseSets(
  programDayExerciseId: string,
  sets: string | null
) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const trimmed = sets?.trim() || null;

  // A movement swap (or a reps override) can coexist on the same override
  // row -- read them first so clearing the sets override doesn't also
  // deactivate an unrelated active swap/reps change sharing this row.
  const { data: existing } = await supabase
    .from("client_program_overrides")
    .select("substitute_exercise_id, reps_override")
    .eq("client_id", me.id)
    .eq("program_day_exercise_id", programDayExerciseId)
    .maybeSingle();

  const { error } = await supabase.from("client_program_overrides").upsert(
    {
      client_id: me.id,
      program_day_exercise_id: programDayExerciseId,
      sets_override: trimmed,
      edited_by: "client",
      active:
        trimmed !== null ||
        !!existing?.substitute_exercise_id ||
        !!existing?.reps_override,
    },
    { onConflict: "client_id,program_day_exercise_id" }
  );

  if (error) throw new Error(error.message);

  revalidatePath("/client/program");
}

export async function setProgramExerciseReps(
  programDayExerciseId: string,
  reps: string | null
) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const trimmed = reps?.trim() || null;

  // Same coexistence concern as setProgramExerciseSets, just for reps.
  const { data: existing } = await supabase
    .from("client_program_overrides")
    .select("substitute_exercise_id, sets_override")
    .eq("client_id", me.id)
    .eq("program_day_exercise_id", programDayExerciseId)
    .maybeSingle();

  const { error } = await supabase.from("client_program_overrides").upsert(
    {
      client_id: me.id,
      program_day_exercise_id: programDayExerciseId,
      reps_override: trimmed,
      edited_by: "client",
      active:
        trimmed !== null ||
        !!existing?.substitute_exercise_id ||
        !!existing?.sets_override,
    },
    { onConflict: "client_id,program_day_exercise_id" }
  );

  if (error) throw new Error(error.message);

  revalidatePath("/client/program");
}

export async function logMyWorkout(programDayId: string, formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const date = String(formData.get("date") ?? "");
  if (!date) throw new Error("Date is required.");
  const dayNotes = String(formData.get("day_notes") ?? "").trim();
  const ratingRaw = String(formData.get("rating") ?? "").trim();
  const rating = ratingRaw ? Number(ratingRaw) : null;

  const sleep = String(formData.get("sleep") ?? "").trim();
  const water = String(formData.get("water") ?? "").trim();
  const food = String(formData.get("food") ?? "").trim();
  const energy = String(formData.get("energy") ?? "").trim();
  const mood = String(formData.get("mood") ?? "").trim();

  const { data: day } = await supabase
    .from("program_days")
    .select(
      "day_number, day_label, program_day_exercises(id, position, sets, reps, exercise_id, exercises(name))"
    )
    .eq("id", programDayId)
    .maybeSingle();

  // Not a template day -- check whether it's a day that exists only for
  // this client instead (added from the coach's Program tab, see
  // client_extra_program_days). Its exercises always live in
  // client_custom_program_days (extra_day_id), there's no template to
  // fall back to.
  let extraDay: { day_number: number; day_label: string } | null = null;
  if (!day) {
    const { data } = await supabase
      .from("client_extra_program_days")
      .select("day_number, day_label")
      .eq("id", programDayId)
      .eq("client_id", me.id)
      .maybeSingle();
    extraDay = data;
  }

  if (!day && !extraDay) throw new Error("Program day not found.");

  const effectiveDayNumber = day ? day.day_number : extraDay!.day_number;
  const effectiveDayLabel = day ? day.day_label : extraDay!.day_label;

  // A client whose coach fully replaced this day with a custom list (via
  // "Add to program"/"make permanent") logs against that list instead of
  // the shared template -- see client_custom_program_days. A client-only
  // extra day always works this way, there's no template branch for it.
  const { data: customRows } = day
    ? await supabase
        .from("client_custom_program_days")
        .select("id, position, exercise_name, sets, reps")
        .eq("client_id", me.id)
        .eq("program_day_id", programDayId)
        .order("position")
    : await supabase
        .from("client_custom_program_days")
        .select("id, position, exercise_name, sets, reps")
        .eq("client_id", me.id)
        .eq("extra_day_id", programDayId)
        .order("position");

  let entries: SessionEntry[];

  if (!day || (customRows && customRows.length > 0)) {
    entries = (customRows ?? []).map((c) => {
      const weight = String(formData.get(`weight_${c.id}`) ?? "").trim();
      const notes = String(formData.get(`notes_${c.id}`) ?? "").trim();
      const mediaPath =
        String(formData.get(`media_path_${c.id}`) ?? "").trim() || null;
      return {
        exercise: c.exercise_name,
        sets: c.sets ?? "",
        reps: c.reps ?? "",
        weight,
        notes,
        media_path: mediaPath,
      };
    });
  } else {
    const { data: overrides } = await supabase
      .from("client_program_overrides")
      .select("program_day_exercise_id, substitute_exercise_id, sets_override")
      .eq("client_id", me.id)
      .eq("active", true);

    const overrideMap = new Map(
      (overrides ?? []).map((o) => [o.program_day_exercise_id, o.substitute_exercise_id])
    );
    const setsOverrideMap = new Map(
      (overrides ?? []).map((o) => [o.program_day_exercise_id, o.sets_override])
    );

    const substituteIds = [...overrideMap.values()].filter(
      (id): id is string => !!id
    );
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
      .slice()
      .sort((a, b) => a.position - b.position);

    entries = await Promise.all(
      pdes.map(async (pde) => {
        const substituteId = overrideMap.get(pde.id) ?? null;
        const effectiveName = substituteId
          ? subNameById.get(substituteId) ?? pde.exercises?.name ?? ""
          : pde.exercises?.name ?? "";
        const weight = String(formData.get(`weight_${pde.id}`) ?? "").trim();
        const notes = String(formData.get(`notes_${pde.id}`) ?? "").trim();

        // Uploaded client-side straight to Storage before this action runs
        // (see WorkoutLogForm) -- see addNutritionLog above for why.
        const mediaPath =
          String(formData.get(`media_path_${pde.id}`) ?? "").trim() || null;

        return {
          exercise: effectiveName,
          // Only ever differs from `exercise` when substituteId is set --
          // stored as a plain string (not re-derived from exercise_id at
          // render time) so an old log entry still reads correctly even if
          // the exercise is later renamed or removed from the library.
          prescribed_exercise: pde.exercises?.name ?? "",
          exercise_id: pde.exercise_id,
          substitute_exercise_id: substituteId,
          sets: setsOverrideMap.get(pde.id) || pde.sets || "",
          reps: pde.reps ?? "",
          weight,
          notes,
          media_path: mediaPath,
        };
      })
    );
  }

  // Auto-detected rather than asked -- coached if this date matches an
  // actual scheduled/confirmed time (recurring weekly slot, or a
  // one-off confirmed request), solo otherwise. No extra tap needed
  // logging a normal session, and a fully self-led client (no standing
  // schedule at all) correctly lands as solo every time.
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const { data: scheduleMatches } = await supabase
    .from("client_schedules")
    .select("id, cadence, anchor_date")
    .eq("client_id", me.id)
    .eq("day_of_week", dayOfWeek)
    .eq("active", true);
  const scheduleMatch = (scheduleMatches ?? []).find((s) =>
    cadenceMatchesWeek(s.anchor_date, s.cadence, date)
  );
  const { data: occurrenceMatch } = await supabase
    .from("session_occurrences")
    .select("id")
    .eq("client_id", me.id)
    .eq("occurrence_date", date)
    .in("status", ["scheduled", "completed"])
    .limit(1)
    .maybeSingle();
  const coached = !!(scheduleMatch || occurrenceMatch);

  const { error } = await supabase.from("sessions").insert({
    client_id: me.id,
    day_label: `Day ${effectiveDayNumber}: ${effectiveDayLabel}`,
    date,
    entries,
    rating,
    day_notes: dayNotes || null,
    logged_by: "client",
    coached,
  });

  if (error) throw new Error(error.message);

  // Captured in the same breath as the workout rating on purpose -- the
  // point is to let the client (and coach) see the connection between how
  // the week outside the gym went and how the session itself felt/went.
  if (sleep || water || food || energy || mood) {
    const { error: checkinError } = await supabase.from("checkins").insert({
      client_id: me.id,
      date,
      sleep: sleep || null,
      water: water || null,
      food: food || null,
      energy: energy || null,
      mood: mood || null,
      logged_by: "client",
    });
    if (checkinError) throw new Error(checkinError.message);
  }

  // Same as when the coach logs a session -- a logged workout means that
  // date's occurrence was attended, feeding the existing attendance/risk
  // tracking. Doesn't overwrite an already-completed row (the trigger
  // blocks that) and never touches cancelled/late_cancelled history.
  await supabase.from("session_occurrences").upsert(
    { client_id: me.id, occurrence_date: date, status: "completed" },
    { onConflict: "client_id,occurrence_date" }
  );

  revalidatePath("/client/program");
  revalidatePath("/client/dashboard");
  // Nothing on the page visibly changed before this -- the same log form
  // just sat there looking submittable, which made it easy to hit "Log
  // this workout" a second time and end up with a duplicate. The caller
  // (WorkoutLogForm) navigates to /client/program?logged=<n> with this,
  // forcing a fresh page load with a clear confirmation banner and
  // collapsing the just-logged day's form behind a deliberate "log it
  // again" disclosure -- same effect as the redirect() this used to call
  // directly, moved client-side since redirect()'s internal throw can't
  // be used safely from inside a try/catch around a client-invoked action.
  return effectiveDayNumber;
}

// Repeats a freestyle workout the coach named (and so marked repeatable) --
// pulls the saved exercise/sets/reps straight from that session's entries,
// letting the client only fill in weight/notes for today, same shape as a
// normal program-day log but sourced from a one-off session instead of
// program_day_exercises.
export async function logRepeatWorkout(sourceSessionId: string, formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const { data: source } = await supabase
    .from("sessions")
    .select("entries, workout_name")
    .eq("id", sourceSessionId)
    .eq("client_id", me.id)
    .eq("session_type", "freestyle")
    .not("workout_name", "is", null)
    .maybeSingle();

  if (!source) throw new Error("That workout couldn't be found.");

  const date = String(formData.get("date") ?? "");
  if (!date) throw new Error("Date is required.");
  const dayNotes = String(formData.get("day_notes") ?? "").trim();
  const ratingRaw = String(formData.get("rating") ?? "").trim();
  const rating = ratingRaw ? Number(ratingRaw) : null;

  const weights = formData.getAll("weight") as string[];
  const notes = formData.getAll("notes") as string[];

  const sourceEntries = source.entries as SessionEntry[];
  const entries: SessionEntry[] = sourceEntries.map((e, i) => {
    const entry: SessionEntry = {
      exercise: e.exercise,
      sets: e.sets,
      reps: e.reps,
      weight: weights[i]?.trim() ?? "",
    };
    const noteTrimmed = notes[i]?.trim();
    if (noteTrimmed) entry.notes = noteTrimmed;
    // Carried over from the original logging -- if that exercise was
    // matched to the library, the repeated instance stays linked too.
    if (e.exercise_id) entry.exercise_id = e.exercise_id;
    return entry;
  });

  // Same auto-detection as logMyWorkout -- coached if this date matches an
  // actual scheduled/confirmed time, solo otherwise.
  const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
  const { data: scheduleMatches } = await supabase
    .from("client_schedules")
    .select("id, cadence, anchor_date")
    .eq("client_id", me.id)
    .eq("day_of_week", dayOfWeek)
    .eq("active", true);
  const scheduleMatch = (scheduleMatches ?? []).find((s) =>
    cadenceMatchesWeek(s.anchor_date, s.cadence, date)
  );
  const { data: occurrenceMatch } = await supabase
    .from("session_occurrences")
    .select("id")
    .eq("client_id", me.id)
    .eq("occurrence_date", date)
    .in("status", ["scheduled", "completed"])
    .limit(1)
    .maybeSingle();
  const coached = !!(scheduleMatch || occurrenceMatch);

  const { error } = await supabase.from("sessions").insert({
    client_id: me.id,
    day_label: source.workout_name,
    date,
    entries,
    rating,
    day_notes: dayNotes || null,
    logged_by: "client",
    session_type: "freestyle",
    workout_name: source.workout_name,
    coached,
  });

  if (error) throw new Error(error.message);

  // Same as logMyWorkout -- a logged workout means that date's occurrence
  // was attended.
  await supabase.from("session_occurrences").upsert(
    { client_id: me.id, occurrence_date: date, status: "completed" },
    { onConflict: "client_id,occurrence_date" }
  );

  revalidatePath("/client/my-workouts");
  revalidatePath("/client/dashboard");
  return source.workout_name as string;
}

// Lets a client remove a workout she logged herself -- most often an
// accidental duplicate from re-submitting the log form. Scoped to her own
// client-logged sessions only; a coach-logged session can't be touched
// here (matches the "sessions: client deletes own logged" RLS policy).
export async function deleteMyLoggedSession(sessionId: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();

  const { error } = await supabase
    .from("sessions")
    .delete()
    .eq("id", sessionId)
    .eq("client_id", me.id)
    .eq("logged_by", "client");

  if (error) throw new Error(error.message);

  revalidatePath("/client/history");
  revalidatePath("/client/dashboard");
  revalidatePath("/client/progress");
}

export async function addHabit(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  const details = parseHabitDetailsFormData(formData);

  const supabase = await createClient();
  const { error } = await supabase.from("client_habits").insert({
    client_id: me.id,
    name,
    created_by: "client",
    ...details,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/client/habits");
  revalidatePath("/client/dashboard");
}

// Lets a client fill in or change a habit's details after the fact --
// same fields and parsing as the add form, just targeting an existing
// row. Mirrors the coach's own updateHabitDetailsForClient so the two
// can't drift apart on what's editable.
export async function updateHabit(habitId: string, formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const details = parseHabitDetailsFormData(formData);
  const supabase = await createClient();
  const { error } = await supabase
    .from("client_habits")
    .update(details)
    .eq("id", habitId)
    .eq("client_id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/habits");
  revalidatePath("/client/dashboard");
}

// Soft-archives a habit instead of deleting it, so its history (logs,
// streaks) survives if the client ever wants to pick it back up -- same
// reasoning as pausing elsewhere in the app rather than destroying data.
export async function archiveHabit(habitId: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_habits")
    .update({ active: false })
    .eq("id", habitId)
    .eq("client_id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/habits");
  revalidatePath("/client/dashboard");
}

export async function unarchiveHabit(habitId: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_habits")
    .update({ active: true })
    .eq("id", habitId)
    .eq("client_id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/habits");
  revalidatePath("/client/dashboard");
}

// Cycles a day-box through empty -> level 1 (teal) -> level 2 (gold) ->
// level 3 (pink) -> empty. A single click target is simpler here than a
// color-swatch picker given the app has no client-side interactivity to
// pop one open, and the cycle is short enough to tap through. Only used
// for 'check' habits -- a 'quantity' habit logs through logHabitQuantity
// instead.
export async function cycleHabitLog(habitId: string, logDate: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("client_habit_logs")
    .select("id, level")
    .eq("habit_id", habitId)
    .eq("log_date", logDate)
    .maybeSingle();

  if (!existing) {
    const { error } = await supabase
      .from("client_habit_logs")
      .insert({ habit_id: habitId, client_id: me.id, log_date: logDate, level: 1 });
    if (error) throw new Error(error.message);
  } else if (existing.level >= 3) {
    const { error } = await supabase
      .from("client_habit_logs")
      .delete()
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("client_habit_logs")
      .update({ level: existing.level + 1 })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  }

  revalidatePath("/client/habits");
  revalidatePath("/client/dashboard");
}

// Logs a numeric value for a 'quantity' habit (e.g. "6" glasses of water).
// A value of null clears the day's log entirely. Keeps the day's note (if
// any) either way -- same "note survives independent of the measured
// part" rule as upsertHabitLogNote/upsertSymptomNote.
export async function logHabitQuantity(habitId: string, logDate: string, value: number | null) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("client_habit_logs")
    .select("id, note")
    .eq("habit_id", habitId)
    .eq("log_date", logDate)
    .maybeSingle();

  if (value == null) {
    if (existing) {
      if (existing.note) {
        const { error } = await supabase
          .from("client_habit_logs")
          .update({ value: null, level: null })
          .eq("id", existing.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await supabase
          .from("client_habit_logs")
          .delete()
          .eq("id", existing.id);
        if (error) throw new Error(error.message);
      }
    }
  } else if (existing) {
    const { error } = await supabase
      .from("client_habit_logs")
      .update({ value, level: 1 })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("client_habit_logs")
      .insert({ habit_id: habitId, client_id: me.id, log_date: logDate, value, level: 1 });
    if (error) throw new Error(error.message);
  }

  revalidatePath("/client/habits");
  revalidatePath("/client/dashboard");
}

// Adds or edits a day's note in words, independent of the level/value --
// same upsert pattern as upsertSymptomNote.
export async function upsertHabitLogNote(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const habitId = String(formData.get("habit_id") ?? "");
  const logDate = String(formData.get("log_date") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (!habitId || !logDate) throw new Error("Missing habit or date.");

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("client_habit_logs")
    .select("id")
    .eq("habit_id", habitId)
    .eq("log_date", logDate)
    .eq("client_id", me.id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("client_habit_logs")
      .update({ note: note || null })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    if (!note) throw new Error("Write something before saving.");
    const { error } = await supabase.from("client_habit_logs").insert({
      habit_id: habitId,
      client_id: me.id,
      log_date: logDate,
      level: null,
      note,
    });
    if (error) throw new Error(error.message);
  }

  revalidatePath("/client/habits");
  revalidatePath("/client/dashboard");
}

export async function addSymptomTracker(name: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");
  const trimmed = name.trim();
  if (!trimmed) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_symptoms")
    .insert({ client_id: me.id, name: trimmed });
  if (error) throw new Error(error.message);

  revalidatePath("/client/symptoms");
}

export async function deleteSymptomTracker(symptomId: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_symptoms")
    .delete()
    .eq("id", symptomId)
    .eq("client_id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/symptoms");
}

// Same tap-to-cycle pattern as cycleHabitLog above -- empty -> level 1
// (teal) -> level 2 (gold) -> level 3 (pink) -> empty. A day can also carry
// just a note with no level at all (see upsertSymptomNote) -- tapping the
// circle on one of those starts it at level 1 without disturbing the note,
// and cycling back past level 3 clears the level but keeps the row (and
// its note) rather than deleting it, unless there's no note to keep.
export async function cycleSymptomLog(symptomId: string, logDate: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("client_symptom_day_logs")
    .select("id, level, note")
    .eq("symptom_id", symptomId)
    .eq("log_date", logDate)
    .maybeSingle();

  if (!existing) {
    const { error } = await supabase
      .from("client_symptom_day_logs")
      .insert({ symptom_id: symptomId, client_id: me.id, log_date: logDate, level: 1 });
    if (error) throw new Error(error.message);
  } else if (existing.level == null) {
    const { error } = await supabase
      .from("client_symptom_day_logs")
      .update({ level: 1 })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else if (existing.level >= 3) {
    if (existing.note) {
      const { error } = await supabase
        .from("client_symptom_day_logs")
        .update({ level: null })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from("client_symptom_day_logs")
        .delete()
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    }
  } else {
    const { error } = await supabase
      .from("client_symptom_day_logs")
      .update({ level: existing.level + 1 })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  }

  revalidatePath("/client/symptoms");
}

// Adds or edits a day's note in words -- independent of the color level,
// so a client can describe what happened on a day without being forced to
// also rate its severity. Upserts: creates the day's row (no level) if it
// doesn't exist yet, or just updates the note/sharing on one that does
// (preserving whatever level, if any, is already set).
export async function upsertSymptomNote(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const symptomId = String(formData.get("symptom_id") ?? "");
  const logDate = String(formData.get("log_date") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  const sharedWithCoach = formData.get("shared_with_coach") === "on";
  if (!symptomId || !logDate) throw new Error("Missing symptom or date.");

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("client_symptom_day_logs")
    .select("id")
    .eq("symptom_id", symptomId)
    .eq("log_date", logDate)
    .eq("client_id", me.id)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("client_symptom_day_logs")
      .update({ note: note || null, shared_with_coach: sharedWithCoach })
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    if (!note) throw new Error("Write something before saving.");
    const { error } = await supabase.from("client_symptom_day_logs").insert({
      symptom_id: symptomId,
      client_id: me.id,
      log_date: logDate,
      level: null,
      note,
      shared_with_coach: sharedWithCoach,
    });
    if (error) throw new Error(error.message);
  }

  revalidatePath("/client/symptoms");
}

export async function addNutritionLog(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const logDate = String(formData.get("log_date") ?? "");
  if (!logDate) throw new Error("Date is required.");

  const numOrNull = (key: string) => {
    const raw = String(formData.get(key) ?? "").trim();
    return raw ? Number(raw) : null;
  };
  // hunger_before/fullness_after/satisfaction have a check constraint
  // (1-10, 1-10, 1-5) -- the form's min/max attributes are only a
  // suggestion to the browser, not something it always enforces (pasted
  // values, some mobile keyboards, autofill), so an out-of-range number
  // reaching the insert below would violate the constraint and crash
  // instead of saving. Clamp into range rather than trust the browser.
  const clampedIntOrNull = (key: string, min: number, max: number) => {
    const n = numOrNull(key);
    if (n === null || !Number.isFinite(n)) return null;
    return Math.min(max, Math.max(min, Math.round(n)));
  };
  const textOrNull = (key: string) => {
    const raw = String(formData.get(key) ?? "").trim();
    return raw || null;
  };

  const supabase = await createClient();

  // The photo, if any, is uploaded client-side straight to Storage before
  // this action is called (see NutritionLogForm) -- Vercel caps a server
  // action's own request body at 4.5MB, well under a real phone photo, so
  // the bytes can't travel through here. Only the resulting path does.
  const photoPath = textOrNull("photo_path");

  const { error } = await supabase.from("client_nutrition_logs").insert({
    client_id: me.id,
    log_date: logDate,
    meal_label: textOrNull("meal_label"),
    description: textOrNull("description"),
    hunger_before: clampedIntOrNull("hunger_before", 1, 10),
    fullness_after: clampedIntOrNull("fullness_after", 1, 10),
    satisfaction: clampedIntOrNull("satisfaction", 1, 5),
    calories: numOrNull("calories"),
    protein_g: numOrNull("protein_g"),
    carbs_g: numOrNull("carbs_g"),
    fat_g: numOrNull("fat_g"),
    notes: textOrNull("notes"),
    photo_path: photoPath,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/client/nutrition");
}

export async function deleteNutritionLog(logId: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_nutrition_logs")
    .delete()
    .eq("id", logId)
    .eq("client_id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/nutrition");
}

function parseRecipeFormData(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Name is required.");

  const servingsRaw = String(formData.get("servings") ?? "").trim();
  const servings = servingsRaw ? Number(servingsRaw) : 1;
  if (!Number.isFinite(servings) || servings <= 0) {
    throw new Error("Servings must be a positive number.");
  }

  const numOrNull = (key: string) => {
    const raw = String(formData.get(key) ?? "").trim();
    return raw ? Number(raw) : null;
  };
  const textOrNull = (key: string) => {
    const raw = String(formData.get(key) ?? "").trim();
    return raw || null;
  };

  return {
    name,
    servings,
    calories: numOrNull("calories"),
    protein_g: numOrNull("protein_g"),
    carbs_g: numOrNull("carbs_g"),
    fat_g: numOrNull("fat_g"),
    ingredients: textOrNull("ingredients"),
    instructions: textOrNull("instructions"),
    notes: textOrNull("notes"),
  };
}

// Builds the client's own "cookbook" -- nutrition for the whole batch as
// entered (not pre-divided into per-serving), so a meal prepped once can
// be called back on any day it's eaten instead of re-typing every macro.
export async function addRecipe(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const details = parseRecipeFormData(formData);
  const supabase = await createClient();
  const { error } = await supabase
    .from("client_recipes")
    .insert({ client_id: me.id, ...details });
  if (error) throw new Error(error.message);

  revalidatePath("/client/recipes");
  revalidatePath("/client/nutrition");
}

export async function updateRecipe(recipeId: string, formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const details = parseRecipeFormData(formData);
  const supabase = await createClient();
  const { error } = await supabase
    .from("client_recipes")
    .update(details)
    .eq("id", recipeId)
    .eq("client_id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/recipes");
  revalidatePath("/client/nutrition");
}

// Soft-archives a recipe instead of deleting it -- same reasoning as
// habits: past nutrition logs that were logged from it keep their own
// snapshot values regardless, but there's no reason to lose the recipe
// itself just because it's not in current rotation.
export async function archiveRecipe(recipeId: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_recipes")
    .update({ active: false })
    .eq("id", recipeId)
    .eq("client_id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/recipes");
  revalidatePath("/client/nutrition");
}

export async function unarchiveRecipe(recipeId: string) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("client_recipes")
    .update({ active: true })
    .eq("id", recipeId)
    .eq("client_id", me.id);
  if (error) throw new Error(error.message);

  revalidatePath("/client/recipes");
  revalidatePath("/client/nutrition");
}

// Calling back a saved recipe instead of re-entering every macro -- logs
// `servings_eaten` worth of it as a nutrition log entry. The entry stores
// the computed snapshot (see scaledNutrition), not a live reference, so
// it stays accurate even if the recipe is edited or archived later.
export async function logNutritionFromRecipe(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const recipeId = String(formData.get("recipe_id") ?? "");
  const logDate = String(formData.get("log_date") ?? "");
  if (!recipeId || !logDate) throw new Error("Pick a recipe and a date.");

  const servingsRaw = String(formData.get("servings_eaten") ?? "").trim();
  const servingsEaten = servingsRaw ? Number(servingsRaw) : 1;
  if (!Number.isFinite(servingsEaten) || servingsEaten <= 0) {
    throw new Error("Servings must be a positive number.");
  }

  const supabase = await createClient();
  const { data: recipe, error: recipeError } = await supabase
    .from("client_recipes")
    .select("servings, calories, protein_g, carbs_g, fat_g, name")
    .eq("id", recipeId)
    .eq("client_id", me.id)
    .maybeSingle();
  if (recipeError) throw new Error(recipeError.message);
  if (!recipe) throw new Error("Recipe not found.");

  const nutrition = scaledNutrition(recipe, servingsEaten);
  const mealLabel = String(formData.get("meal_label") ?? "").trim() || recipe.name;

  const { error } = await supabase.from("client_nutrition_logs").insert({
    client_id: me.id,
    log_date: logDate,
    meal_label: mealLabel,
    recipe_id: recipeId,
    servings_logged: servingsEaten,
    calories: nutrition.calories,
    protein_g: nutrition.protein_g,
    carbs_g: nutrition.carbs_g,
    fat_g: nutrition.fat_g,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/client/nutrition");
}

function foodItemInsertFromExternal(r: Awaited<ReturnType<typeof searchExternalFoods>>[number]) {
  return {
    source: r.source,
    external_id: r.external_id,
    barcode: r.barcode,
    name: r.name,
    brand: r.brand,
    default_serving_label: r.default_serving_label,
    default_serving_grams: r.default_serving_grams,
    calories_per_100g: r.calories_per_100g,
    protein_g_per_100g: r.protein_g_per_100g,
    carbs_g_per_100g: r.carbs_g_per_100g,
    fat_g_per_100g: r.fat_g_per_100g,
    is_shared: true,
  };
}

// Searches the local food library first (fast, and already covers anything
// anyone has scanned/searched/logged before), then also hits Open Food
// Facts + USDA -- any fresh external hits get cached into the shared
// library (see food_items: client caches external lookups policy) so the
// next search for the same food, by anyone, stays local.
export async function searchFoodItems(query: string): Promise<FoodItem[]> {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const supabase = await createClient();
  const { data: local } = (await supabase
    .from("food_items")
    .select("*")
    .ilike("name", `%${trimmed}%`)
    .limit(20)) as { data: FoodItem[] | null };

  const externalResults = await searchExternalFoods(trimmed, 8);
  let cached: FoodItem[] = [];
  if (externalResults.length > 0) {
    // Postgres rejects an upsert that touches the same row twice.
    const unique = new Map(externalResults.map((r) => [`${r.source}:${r.external_id}`, r]));
    const { data, error } = (await supabase
      .from("food_items")
      .upsert([...unique.values()].map(foodItemInsertFromExternal), { onConflict: "source,external_id" })
      .select("*")) as { data: FoodItem[] | null; error: { message: string } | null };
    if (error) throw new Error(error.message);
    cached = data ?? [];
  }

  const byId = new Map<string, FoodItem>();
  for (const item of [...(local ?? []), ...cached]) byId.set(item.id, item);
  return [...byId.values()];
}

// Barcode-first lookup: the local cache (anyone's prior scan of the same
// barcode), then Open Food Facts (USDA has no useful barcode lookup).
export async function lookupFoodByBarcode(barcode: string): Promise<FoodItem | null> {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const trimmed = barcode.trim();
  if (!trimmed) return null;

  const supabase = await createClient();
  const { data: existing } = (await supabase
    .from("food_items")
    .select("*")
    .eq("barcode", trimmed)
    .limit(1)
    .maybeSingle()) as { data: FoodItem | null };
  if (existing) return existing;

  const result = await fetchOpenFoodFactsByBarcode(trimmed);
  if (!result) return null;

  const { data: inserted, error } = (await supabase
    .from("food_items")
    .upsert(foodItemInsertFromExternal(result), { onConflict: "source,external_id" })
    .select("*")
    .single()) as { data: FoodItem | null; error: { message: string } | null };
  if (error) throw new Error(error.message);
  return inserted;
}

// Logging a quantity of a food library item (scanned, searched, or a saved
// custom food) -- same snapshot approach as logNutritionFromRecipe above,
// the entry stays accurate even if the food item is later edited/removed.
export async function logFoodItem(formData: FormData) {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

  const foodItemId = String(formData.get("food_item_id") ?? "");
  const logDate = String(formData.get("log_date") ?? "");
  if (!foodItemId || !logDate) throw new Error("Pick a food and a date.");

  const quantityRaw = String(formData.get("quantity") ?? "").trim();
  const quantity = quantityRaw ? Number(quantityRaw) : 1;
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error("Quantity must be a positive number.");
  }
  const unit = String(formData.get("unit") ?? "serving");
  if (!isFoodUnit(unit)) throw new Error("Invalid unit.");

  const supabase = await createClient();
  const { data: item, error: itemError } = (await supabase
    .from("food_items")
    .select("*")
    .eq("id", foodItemId)
    .maybeSingle()) as { data: FoodItem | null; error: { message: string } | null };
  if (itemError) throw new Error(itemError.message);
  if (!item) throw new Error("Food not found.");

  const unitSize = foodUnitSize(item, unit);
  if (!unitSize) throw new Error("That unit can't be used for this food.");
  const nutrition = scaledFoodNutrition(item, quantity, unit);
  const typedMeal = String(formData.get("meal_label") ?? "").trim();
  const amount = formatFoodQuantity(quantity, unit);

  const { error } = await supabase.from("client_nutrition_logs").insert({
    client_id: me.id,
    log_date: logDate,
    meal_label: typedMeal || item.name,
    description: typedMeal ? `${item.name} — ${amount}` : amount,
    food_item_id: foodItemId,
    // Stored in grams or servings whatever unit was picked; the amount as
    // the client entered it is kept in the description.
    food_quantity: unit === "serving" ? quantity : Math.round(quantity * unitSize.size * 1000) / 1000,
    food_quantity_unit: unit === "serving" ? "serving" : unitSize.basis,
    calories: nutrition.calories,
    protein_g: nutrition.protein_g,
    carbs_g: nutrition.carbs_g,
    fat_g: nutrition.fat_g,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/client/nutrition");
}

// A client's own private food (their go-to protein shake, a recipe they
// haven't bothered to add as a full recipe) -- described the same
// "whole amount, however it's known" way as a recipe (per-serving macros),
// not per-100g, since a client typing this in rarely knows the gram weight.
export async function addPersonalFoodItem(formData: FormData): Promise<FoodItem> {
  const me = await getMyClient();
  if (!me) throw new Error("No linked client profile found.");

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
  const { data, error } = (await supabase
    .from("food_items")
    .insert({
      source: "custom",
      name,
      brand: textOrNull("brand"),
      default_serving_label: textOrNull("default_serving_label"),
      calories_per_serving: numOrNull("calories"),
      protein_g_per_serving: numOrNull("protein_g"),
      carbs_g_per_serving: numOrNull("carbs_g"),
      fat_g_per_serving: numOrNull("fat_g"),
      is_shared: false,
      created_by_client_id: me.id,
    })
    .select("*")
    .single()) as { data: FoodItem | null; error: { message: string } | null };
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Could not save this food.");

  revalidatePath("/client/nutrition");
  return data;
}

export async function logMealSuggestion(suggestionId: string): Promise<{ error?: string }> {
  const me = await getMyClient();
  if (!me) return { error: "No linked client profile found." };

  const supabase = await createClient();
  const { data: suggestion } = (await supabase
    .from("meal_suggestions")
    .select("*")
    .eq("id", suggestionId)
    .eq("client_id", me.id)
    .maybeSingle()) as { data: MealSuggestion | null };
  if (!suggestion) return { error: "That idea isn't available anymore." };

  const { error } = await supabase.from("client_nutrition_logs").insert({
    client_id: me.id,
    log_date: toDateString(nowInBusinessTz()),
    meal_label: suggestion.title,
    meal_suggestion_id: suggestion.id,
    calories: suggestion.calories,
    protein_g: suggestion.protein_g,
    carbs_g: suggestion.carbs_g,
    fat_g: suggestion.fat_g,
  });
  if (error) return { error: error.message };

  revalidatePath("/client/nutrition");
  return {};
}

// Clients only have read access to suggestions; this database function sets
// dismissed_at on their own row and nothing else.
export async function dismissMealSuggestion(suggestionId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("dismiss_meal_suggestion", {
    suggestion_id: suggestionId,
  });
  if (error) return { error: error.message };

  revalidatePath("/client/nutrition");
  return {};
}

export async function saveFoodAllergies(answer: string): Promise<{ error?: string }> {
  const me = await getMyClient();
  if (!me) return { error: "No linked client profile found." };
  const food_allergies = String(answer ?? "").trim();
  if (!food_allergies) return { error: "Write your allergies, or tap “No food allergies.”" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("client_intake")
    .update({ food_allergies })
    .eq("client_id", me.id)
    .select("id");
  if (error || !data?.length) {
    console.error("Failed to save food allergies", error);
    return { error: "That didn't save. Please try again, or tell Mickey directly." };
  }

  revalidatePath("/client/nutrition");
  return {};
}
