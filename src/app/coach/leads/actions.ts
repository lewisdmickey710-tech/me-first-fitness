"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  sendLeadAssessmentConfirmedEmail,
  sendPacketEmail,
  sendPreviewAccessEmail,
  sendWelcomeToClientEmail,
} from "@/lib/email";
import { formatTimeOfDay } from "@/lib/schedule";
import type { BusinessSettings, RequestStatus } from "@/lib/types";

const PREVIEW_PHASES = ["1", "2", "3", "4"] as const;

// Grants (or updates) "while you think about it" preview access -- works
// for a brand-new prospect (no leads row yet, e.g. someone she met in
// person rather than through Request an Assessment) and for an existing
// lead alike, since both just need a login + the preview fields set. The
// login itself reuses the same generateLink pattern submitAssessmentRequest
// uses for a public signup -- it creates the auth user if they don't have
// one yet, or just returns a fresh link if they do.
export async function enableLeadPreview(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const phone = String(formData.get("phone") ?? "").trim();
  const careProfileId = String(formData.get("care_profile_id") ?? "");
  const phase = String(formData.get("phase") ?? "");

  if (!name || !email || !careProfileId) {
    throw new Error("Name, email, and a track are required.");
  }
  if (!(PREVIEW_PHASES as readonly string[]).includes(phase)) {
    throw new Error("Choose a starting phase.");
  }

  const admin = createAdminClient();
  const supabase = await createClient();

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
    options: {
      redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm`,
    },
  });
  if (linkError) throw new Error(linkError.message);

  const userId = linkData.user.id;
  const actionLink = `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm?token_hash=${linkData.properties.hashed_token}&type=${linkData.properties.verification_type}&next=/`;

  // Never downgrade a real coach or client account that happens to reuse
  // this email -- same guard submitAssessmentRequest uses.
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (existingProfile?.role !== "coach" && existingProfile?.role !== "client") {
    const { error: profileError } = existingProfile
      ? await admin.from("profiles").update({ role: "lead" }).eq("id", userId)
      : await admin.from("profiles").insert({ id: userId, role: "lead" });
    if (profileError) throw new Error(profileError.message);
  }

  const { data: existingLead } = await supabase
    .from("leads")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();

  const previewFields = {
    previewing: true,
    preview_care_profile_id: careProfileId,
    preview_phase: phase,
  };

  let leadId: string;
  if (existingLead) {
    leadId = existingLead.id;
    const { error } = await supabase
      .from("leads")
      .update({ name, phone: phone || null, ...previewFields })
      .eq("id", leadId);
    if (error) throw new Error(error.message);
  } else {
    const { data: newLead, error } = await supabase
      .from("leads")
      .insert({ user_id: userId, name, email, phone: phone || null, ...previewFields })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    leadId = newLead.id;
  }

  await sendPreviewAccessEmail(email, name, actionLink);

  revalidatePath("/coach/sign-ons");
  revalidatePath(`/coach/leads/${leadId}`);
  redirect(`/coach/leads/${leadId}`);
}

export async function disableLeadPreview(leadId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("leads")
    .update({ previewing: false })
    .eq("id", leadId);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/sign-ons");
  revalidatePath(`/coach/leads/${leadId}`);
}

export async function setLeadRequestStatus(
  requestId: string,
  leadId: string,
  status: RequestStatus
) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("lead_assessment_requests")
    .update({ status })
    .eq("id", requestId);

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/leads/${leadId}`);
}

// Confirming used to just flip a status label -- it never actually put
// anything on the schedule, and there was nowhere to record the time
// actually agreed on (often by text, which can differ from whatever the
// lead originally typed). This is the real booking: date/time land here
// and the schedule page reads them directly. Calling it again (an
// already-confirmed request) just updates the time -- for when the
// agreed time changes again.
export async function confirmLeadAssessment(
  requestId: string,
  leadId: string,
  formData: FormData
) {
  const confirmedDate = String(formData.get("confirmed_date") ?? "").trim();
  const confirmedTime = String(formData.get("confirmed_time") ?? "").trim();
  if (!confirmedDate || !confirmedTime) {
    throw new Error("A date and time are required to put this on your calendar.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("lead_assessment_requests")
    .update({
      status: "confirmed",
      confirmed_date: confirmedDate,
      confirmed_time: confirmedTime,
    })
    .eq("id", requestId);

  if (error) throw new Error(error.message);

  // Best-effort -- a failure here shouldn't undo an otherwise-successful
  // confirmation, same reasoning as every other notification-after-the-
  // fact in this app.
  try {
    const [{ data: lead }, { data: businessSettings }] = await Promise.all([
      supabase.from("leads").select("name, email").eq("id", leadId).single(),
      supabase
        .from("business_settings")
        .select("session_address, session_location_notes")
        .eq("id", true)
        .maybeSingle() as unknown as Promise<{
        data: Pick<BusinessSettings, "session_address" | "session_location_notes"> | null;
      }>,
    ]);
    if (lead) {
      await sendLeadAssessmentConfirmedEmail(
        lead.email,
        lead.name,
        `${confirmedDate} at ${formatTimeOfDay(confirmedTime)}`,
        businessSettings
          ? {
              address: businessSettings.session_address,
              notes: businessSettings.session_location_notes,
            }
          : null
      );
    }
  } catch (emailError) {
    console.error("Failed to send lead-assessment-confirmed email", emailError);
  }

  revalidatePath(`/coach/leads/${leadId}`);
  revalidatePath("/coach/schedule");
  revalidatePath("/coach/sign-ons");
}

const ALL_PHASES = ["1", "2", "3", "4"] as const;

// Confirming a paid packet request now actually delivers it -- the $50
// covers all 4 phases of the track, so this requires all 4 PDFs to be
// uploaded, generates a signed URL for each, and emails the set through
// the same Resend pipeline every other app email goes through, then marks
// the request fulfilled. Signed URLs are generated with the admin client
// so no lead-facing storage.objects policy is needed at all.
export async function markPacketSent(packetRequestId: string, leadId: string) {
  const supabase = await createClient();

  const { data: request, error: requestError } = await supabase
    .from("lead_packet_requests")
    .select("care_profile_id")
    .eq("id", packetRequestId)
    .single();
  if (requestError || !request) throw new Error("Packet request not found.");

  const { data: careProfile, error: careProfileError } = await supabase
    .from("care_profiles")
    .select("name")
    .eq("id", request.care_profile_id)
    .single();
  if (careProfileError || !careProfile) throw new Error("Track not found.");

  const { data: packets, error: packetsError } = await supabase
    .from("care_profile_packets")
    .select("phase, storage_path")
    .eq("care_profile_id", request.care_profile_id);
  if (packetsError) throw new Error(packetsError.message);

  const packetByPhase = new Map((packets ?? []).map((p) => [p.phase, p.storage_path]));
  const missingPhases = ALL_PHASES.filter((p) => !packetByPhase.has(p));
  if (missingPhases.length > 0) {
    throw new Error(
      `Missing packet PDFs for phase ${missingPhases.join(", ")} -- upload them from this track's Programs page first.`
    );
  }

  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .select("name, email")
    .eq("id", leadId)
    .single();
  if (leadError || !lead) throw new Error("Lead not found.");

  const admin = createAdminClient();
  const phaseLinks = await Promise.all(
    ALL_PHASES.map(async (phase) => {
      const { data: signed, error: signError } = await admin.storage
        .from("packets")
        .createSignedUrl(packetByPhase.get(phase)!, 60 * 60 * 24 * 7);
      if (signError || !signed) {
        throw new Error(signError?.message ?? "Could not generate a download link.");
      }
      return { phase, url: signed.signedUrl };
    })
  );

  await sendPacketEmail(lead.email, lead.name, careProfile.name, phaseLinks);

  const { error } = await supabase
    .from("lead_packet_requests")
    .update({ status: "paid_and_sent", paid_at: new Date().toISOString() })
    .eq("id", packetRequestId);

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/leads/${leadId}`);
}

const MOVEMENTS = [
  "squat",
  "deadlift_hinge",
  "lunge",
  "push_up",
  "plank",
  "row",
] as const;

export async function addMovementScreening(leadId: string, formData: FormData) {
  const supabase = await createClient();

  const date = String(formData.get("date") ?? "");
  const modifications = String(
    formData.get("modifications_observations") ?? ""
  ).trim();
  const coachNotes = String(formData.get("coach_notes") ?? "").trim();

  if (!date) throw new Error("Date is required.");

  const { data: screening, error: screeningError } = await supabase
    .from("lead_movement_screenings")
    .insert({
      lead_id: leadId,
      date,
      modifications_observations: modifications || null,
      coach_notes: coachNotes || null,
    })
    .select("id")
    .single();

  if (screeningError) throw new Error(screeningError.message);

  const results = MOVEMENTS.map((movement) => {
    const score = String(formData.get(`${movement}_score`) ?? "");
    const pain = formData.get(`${movement}_pain`) === "on";
    const plan = String(formData.get(`${movement}_plan`) ?? "");
    const notes = String(formData.get(`${movement}_notes`) ?? "").trim();
    return {
      screening_id: screening.id,
      movement,
      score: score ? Number(score) : null,
      pain,
      plan: plan || null,
      notes: notes || null,
    };
  });

  const { error: resultsError } = await supabase
    .from("lead_movement_screening_results")
    .insert(results);

  if (resultsError) throw new Error(resultsError.message);

  revalidatePath(`/coach/leads/${leadId}`);
  revalidatePath(`/coach/leads/${leadId}/assessment`);
  redirect(`/coach/leads/${leadId}/assessment`);
}

export async function convertLeadToClient(leadId: string, formData: FormData) {
  const supabase = await createClient();

  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .select("*")
    .eq("id", leadId)
    .single();

  if (leadError || !lead) throw new Error("Lead not found.");

  const care_profile_id = String(formData.get("care_profile_id") ?? "");
  const days_per_week = String(formData.get("days_per_week") ?? "");
  const session_mode = String(formData.get("session_mode") ?? "");
  const sessionsAllottedRaw = String(formData.get("sessions_allotted") ?? "");

  if (!care_profile_id) throw new Error("Care profile is required.");

  const { data: client, error: clientError } = await supabase
    .from("clients")
    .insert({
      name: lead.name,
      user_id: lead.user_id,
      care_profile_id,
      days_per_week: days_per_week ? Number(days_per_week) : null,
      session_mode: session_mode || null,
      sessions_allotted: sessionsAllottedRaw
        ? Number(sessionsAllottedRaw)
        : null,
      // Carry over their profile from the lead side so they aren't asked
      // to redo contact info they already gave as a lead.
      preferred_name: lead.preferred_name,
      date_of_birth: lead.date_of_birth,
      phone: lead.phone,
      email: lead.email,
      emergency_contact_name: lead.emergency_contact_name,
      emergency_contact_phone: lead.emergency_contact_phone,
      physician_name: lead.physician_name,
      physician_phone: lead.physician_phone,
      profile_completed_at: lead.profile_completed_at,
    })
    .select("id")
    .single();

  if (clientError) throw new Error(clientError.message);

  const { error: phaseError } = await supabase
    .from("client_phase_history")
    .insert({
      client_id: client.id,
      cycle_number: 1,
      // Carries over whatever phase they were already previewing, rather
      // than always restarting them at phase 1, so unlocking doesn't undo
      // the starting point she already chose for them.
      phase: lead.preview_phase ?? "1",
      started_on: new Date().toISOString().slice(0, 10),
      planned_weeks: 4,
    });

  if (phaseError) throw new Error(phaseError.message);

  const { error: leadUpdateError } = await supabase
    .from("leads")
    .update({ status: "converted", converted_client_id: client.id })
    .eq("id", leadId);

  if (leadUpdateError) throw new Error(leadUpdateError.message);

  // Carry over their intake answers so they aren't asked to redo the whole
  // questionnaire as a client -- same column set on both tables, just a
  // different owning id.
  const { data: leadIntake } = await supabase
    .from("lead_intake")
    .select("*")
    .eq("lead_id", leadId)
    .maybeSingle();

  if (leadIntake) {
    const { id: _id, lead_id: _leadId, created_at: _createdAt, ...intakeFields } =
      leadIntake;
    const { error: intakeError } = await supabase
      .from("client_intake")
      .insert({ ...intakeFields, client_id: client.id });
    if (intakeError) throw new Error(intakeError.message);

    // Same intake answers, but the Profile tab's primary/secondary goal
    // fields are separate free-text columns nothing ever copied into --
    // give the new client a starting point instead of leaving them blank.
    const goalUpdate: Record<string, string> = {};
    if (leadIntake.goal_change_description) {
      goalUpdate.primary_goal = leadIntake.goal_change_description;
    }
    if (leadIntake.goal_success_3_months) {
      goalUpdate.secondary_goal = leadIntake.goal_success_3_months;
    }
    if (Object.keys(goalUpdate).length > 0) {
      await supabase.from("clients").update(goalUpdate).eq("id", client.id);
    }
  }

  // Flip the linked login from lead to client -- profiles has no coach-write
  // RLS policy (by design, it's sensitive), so this needs the admin client.
  if (lead.user_id) {
    const admin = createAdminClient();
    const { error: roleError } = await admin
      .from("profiles")
      .update({ role: "client" })
      .eq("id", lead.user_id);
    if (roleError) throw new Error(roleError.message);
  }

  try {
    await sendWelcomeToClientEmail(lead.email, lead.name);
  } catch (e) {
    console.error(`Welcome email failed for ${lead.name}:`, e);
  }

  revalidatePath("/coach/leads");
  revalidatePath("/coach/sign-ons");
  revalidatePath("/coach/roster");
  revalidatePath("/coach/dashboard");
  redirect(`/coach/clients/${client.id}`);
}

export async function archiveLead(leadId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from("leads")
    .update({ status: "archived" })
    .eq("id", leadId);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/leads");
  revalidatePath("/coach/sign-ons");
  redirect("/coach/sign-ons");
}

// Unlike clients, leads are often just inquiries or test data -- a real,
// permanent delete (rather than only archive) makes sense here. Cascades
// to lead_assessment_requests/lead_intake/lead_movement_screening. If the
// lead already has a real login (auth user + role='lead' profile), that
// account isn't touched -- it's just left with no linked lead record,
// same graceful "not linked yet" state a client sees before the coach
// links their signup.
export async function deleteLead(leadId: string) {
  const supabase = await createClient();

  const { error } = await supabase.from("leads").delete().eq("id", leadId);

  if (error) throw new Error(error.message);

  revalidatePath("/coach/leads");
  revalidatePath("/coach/sign-ons");
  redirect("/coach/sign-ons");
}

// Records a starting track + phase against the lead (the same
// preview_care_profile_id/preview_phase fields Test the Waters uses) --
// but on its own, with none of enableLeadPreview's side effects (no
// login grant, no email). Lets the assessment page's suggestion be
// confirmed on the spot without turning Test the Waters on for someone
// who's just converting right away.
export async function setLeadStartingPoint(leadId: string, formData: FormData) {
  const supabase = await createClient();

  const careProfileId = String(formData.get("care_profile_id") ?? "").trim();
  const phase = String(formData.get("phase") ?? "").trim();

  if (!careProfileId) throw new Error("Pick a track.");
  if (!(PREVIEW_PHASES as readonly string[]).includes(phase)) {
    throw new Error("Pick a starting phase.");
  }

  const { error } = await supabase
    .from("leads")
    .update({ preview_care_profile_id: careProfileId, preview_phase: phase })
    .eq("id", leadId);

  if (error) throw new Error(error.message);

  revalidatePath(`/coach/leads/${leadId}`);
  revalidatePath(`/coach/leads/${leadId}/assessment`);
}
