import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { CareProfilePicker } from "@/app/coach/roster/new/CareProfilePicker";
import {
  addClientNote,
  addMilestone,
  addFlagOverride,
  advancePhase,
  archiveClient,
  cancelCompPackage,
  clearFlagOverride,
  coachCancelSession,
  coachCancelSessionAsClient,
  confirmVideoSessionRequest,
  deleteClientNote,
  deleteLoggedSession,
  deleteMealSuggestion,
  deleteMeasurement,
  deleteMilestone,
  endClientHold,
  logSelfLedCheckin,
  logSessionOccurrence,
  markCompPackageConverted,
  markMilestoneAchieved,
  markPaymentPaid,
  waivePayment,
  recordExternalDocumentSignature,
  setClientDocumentAssignment,
  setClientPartner,
  setClientPhase,
  setLogEntryCoachNotes,
  setRequestStatus,
  sendTrackingNudge,
  startClientHold,
  submitCheckin,
  setHoldRetainerWaived,
  switchClientToMonthlyCheckIn,
  switchClientToFullCoaching,
  touchProgramUpdated,
  unmarkMilestoneAchieved,
  updateClientProfile,
  updateHabitDetailsForClient,
  promoteDayToCustom,
  hideProgramDayForClient,
  unhideProgramDayForClient,
  removeExtraProgramDay,
} from "@/app/coach/actions";
import { ProgramDayEditor } from "./ProgramDayEditor";
import { CustomProgramDayEditor } from "./CustomProgramDayEditor";
import { AddActivityForm } from "./AddActivityForm";
import { AddActivityToProgramButton } from "./AddActivityToProgramButton";
import { AddDayForm } from "./AddDayForm";
import { SetDayFromWorkoutForm } from "./SetDayFromWorkoutForm";
import type { ExerciseLibraryEntry } from "@/components/exercise-autocomplete";
import { BackLink } from "@/components/back-link";
import { ConfirmButton } from "@/components/confirm-button";
import { MarkViewed } from "./MarkViewed";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Collapsible,
  DeltaField,
  DocumentBody,
  EmptyState,
  Heart,
  Input,
  PhaseBanner,
  Select,
  Sparkline,
  Textarea,
} from "@/components/ui";
import { BodyMapInput } from "@/components/body-map";
import { ItemReplyEditor } from "@/components/item-reply-editor";
import { CalorieGoalField } from "@/components/calorie-goal-field";
import { ACTIVITY_TYPES, exerciseTagLabel, formatReps, phaseInfo, PHASES } from "@/lib/constants";
import { weekInPhase } from "@/lib/phase";
import { nextWindowLabel } from "@/lib/measurement-window";
import {
  describeFrequency,
  FREQUENCY_DAY_LABELS,
  HABIT_CATEGORIES,
  HABIT_FREQUENCIES,
  HABIT_TIMES_OF_DAY,
  isHabitDueOn,
} from "@/lib/habits";
import { perServing } from "@/lib/recipes";
import {
  DAY_NAMES,
  formatSchedule,
  nextSessionForClient,
  scheduleOccursOn,
  upcomingOccurrences,
} from "@/lib/schedule";
import { BUSINESS_TIMEZONE, nowInBusinessTz, toDateString, US_TIMEZONES } from "@/lib/timezone";
import { computeCancellationRisk } from "@/lib/risk";
import { payAsYouGoStatus } from "@/lib/payment-status";
import { FREE_HOLD_DAYS, RETAINER_FEE_PER_WEEK } from "@/lib/retainer";
import {
  isLateCancellation,
  lateCancellationFreeAllotment,
  lateCancellationFeeAmount,
} from "@/lib/cancellation";
import { CALL_DURATION_MINUTES } from "@/lib/video-session";
import { NUTRITION_SESSION_FIELDS } from "@/lib/nutrition-session";
import { distinctIdeas, mealTypeLabel } from "@/lib/meal-suggestions";
import { MealSuggestionForm } from "@/components/meal-suggestion-form";
import {
  LOG_ENTRY_KIND_LABEL,
  LOG_ENTRY_KIND_TONE,
  mergeLogEntries,
} from "@/lib/log-entries";
import type {
  Activity,
  CareProfile,
  Checkin,
  Client,
  ClientDocumentAcknowledgment,
  ClientDocumentAssignment,
  ClientHabit,
  ClientProgressPhoto,
  ClientHabitLog,
  ClientRecipe,
  MealSuggestion,
  ClientIntake,
  ClientFlagOverride,
  ClientMilestone,
  ClientMinorConsent,
  ClientNote,
  ClientNutritionLog,
  CoachItemReply,
  ClientPhaseHistory,
  ClientProgramOverride,
  ClientSchedule,
  ClientSymptomDayLog,
  CompSessionPackage,
  LegalDocument,
  Measurement,
  OccurrenceStatus,
  Payment,
  ServiceCheckin,
  SessionEntry,
  SessionOccurrence,
  SessionRequest,
  SessionType,
  TrainingSession,
} from "@/lib/types";

type SharedSymptomDayLog = ClientSymptomDayLog & {
  client_symptoms: { name: string } | null;
};

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "profile", label: "Profile" },
  { id: "documents", label: "Documents" },
  { id: "program", label: "Program" },
  { id: "log", label: "Log" },
  { id: "attendance", label: "Attendance" },
  { id: "checkins", label: "Check-ins" },
  { id: "measurements", label: "Measurements" },
  { id: "requests", label: "Requests" },
  { id: "payments", label: "Payments" },
] as const;

const SESSION_TYPE_LABEL: Record<SessionType, string> = {
  program: "Program day",
  freestyle: "Freestyle",
  conversation: "Conversation",
  recovery: "Recovery",
  assessment: "Assessment",
  nutritionist: "Nutritionist session",
};

const OCCURRENCE_STATUS_LABEL: Record<OccurrenceStatus, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  rescheduled: "Rescheduled",
  cancelled: "Cancelled",
  late_cancelled: "Late cancel",
};

interface ProgramDayWithExercisesRow {
  id: string;
  day_number: number;
  day_label: string;
  program_day_exercises: {
    id: string;
    position: number;
    sets: string | null;
    reps: string | null;
    tempo: string | null;
    superset_group: string | null;
    exercise_id: string;
    exercises: { id: string; name: string; laterality: string | null } | null;
  }[];
}

function occurrenceBadgeTone(status: OccurrenceStatus) {
  if (status === "scheduled") return "teal" as const;
  if (status === "completed") return "green" as const;
  if (status === "rescheduled") return "gold" as const;
  return "pink" as const; // cancelled, late_cancelled
}

type TabId = (typeof TABS)[number]["id"];

export default async function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { id } = await params;
  const { tab: tabParam } = await searchParams;
  const tab: TabId = (TABS.find((t) => t.id === tabParam)?.id ??
    "overview") as TabId;

  const supabase = await createClient();

  const { data: client } = (await supabase
    .from("clients")
    .select("*, care_profiles(*)")
    .eq("id", id)
    .single()) as {
    data: (Client & { care_profiles: CareProfile | null }) | null;
  };

  if (!client) notFound();

  const [
    { data: sessions },
    { data: checkins },
    { data: activities },
    { data: requests },
    { data: currentPhase },
    { data: measurements },
    { data: serviceCheckins },
    { data: schedules },
    { data: payments },
    { data: occurrences },
    { data: progressPhotos },
  ] = await Promise.all([
    supabase
      .from("sessions")
      .select("*")
      .eq("client_id", id)
      .order("date", { ascending: false }) as unknown as Promise<{
      data: TrainingSession[] | null;
    }>,
    supabase
      .from("checkins")
      .select("*")
      .eq("client_id", id)
      .order("date", { ascending: false }) as unknown as Promise<{
      data: Checkin[] | null;
    }>,
    supabase
      .from("activities")
      .select("*")
      .eq("client_id", id)
      .order("date", { ascending: false }) as unknown as Promise<{
      data: Activity[] | null;
    }>,
    supabase
      .from("requests")
      .select("*")
      .eq("client_id", id)
      .order("created_at", { ascending: false }) as unknown as Promise<{
      data: SessionRequest[] | null;
    }>,
    supabase
      .from("client_phase_history")
      .select("*")
      .eq("client_id", id)
      .is("ended_on", null)
      .order("started_on", { ascending: false })
      .limit(1)
      .maybeSingle() as unknown as Promise<{ data: ClientPhaseHistory | null }>,
    supabase
      .from("measurements")
      .select("*")
      .eq("client_id", id)
      .order("date", { ascending: false }) as unknown as Promise<{
      data: Measurement[] | null;
    }>,
    supabase
      .from("service_checkins")
      .select("*")
      .eq("client_id", id)
      .order("date", { ascending: false }) as unknown as Promise<{
      data: ServiceCheckin[] | null;
    }>,
    supabase
      .from("client_schedules")
      .select("*")
      .eq("client_id", id)
      .eq("active", true) as unknown as Promise<{ data: ClientSchedule[] | null }>,
    supabase
      .from("payments")
      .select("*")
      .eq("client_id", id)
      .order("due_date", { ascending: true }) as unknown as Promise<{
      data: Payment[] | null;
    }>,
    supabase
      .from("session_occurrences")
      .select("*")
      .eq("client_id", id)
      .order("occurrence_date", { ascending: false }) as unknown as Promise<{
      data: SessionOccurrence[] | null;
    }>,
    supabase
      .from("client_progress_photos")
      .select("*")
      .eq("client_id", id)
      .order("date", { ascending: false }) as unknown as Promise<{
      data: ClientProgressPhoto[] | null;
    }>,
  ]);

  const { data: itemReplies } = (await supabase
    .from("coach_item_replies")
    .select("*")
    .eq("client_id", id)) as { data: CoachItemReply[] | null };
  const replyByItemKey = new Map(
    (itemReplies ?? []).map((r) => [`${r.item_type}:${r.item_id}`, r])
  );

  const progressPhotoUrlByPath = new Map<string, string>();
  const progressPhotoPaths = [
    ...new Set((progressPhotos ?? []).map((p) => p.photo_path)),
  ];
  if (progressPhotoPaths.length > 0) {
    await Promise.all(
      progressPhotoPaths.map(async (path) => {
        const { data } = await supabase.storage
          .from("form-checks")
          .createSignedUrl(path, 3600);
        if (data?.signedUrl) progressPhotoUrlByPath.set(path, data.signedUrl);
      })
    );
  }

  const { data: otherClients } = (await supabase
    .from("clients")
    .select("id, name")
    .neq("id", id)
    .is("archived_at", null)
    .order("name")) as { data: { id: string; name: string }[] | null };

  const { data: flagOverrides } = (await supabase
    .from("client_flag_overrides")
    .select("*")
    .eq("client_id", id)
    .order("created_at", { ascending: false })) as { data: ClientFlagOverride[] | null };

  const { data: clientIntake } = (await supabase
    .from("client_intake")
    .select("*")
    .eq("client_id", id)
    .maybeSingle()) as { data: ClientIntake | null };

  // push_subscriptions has no coach-read policy (it's keyed by auth user
  // id, not client_id, and sending already goes through the admin client
  // -- see 0108's own comment) -- read it the same way here, so she can
  // actually see whether a client's device ever registered rather than
  // debugging "they're not getting notifications" blind.
  let pushSubscriptions: { id: string; user_agent: string | null; created_at: string }[] = [];
  if (client.user_id) {
    const admin = createAdminClient();
    const { data } = await admin
      .from("push_subscriptions")
      .select("id, user_agent, created_at")
      .eq("user_id", client.user_id)
      .order("created_at", { ascending: false });
    pushSubscriptions = data ?? [];
  }

  const { data: activeCompPackage } = (await supabase
    .from("comp_session_packages")
    .select("*")
    .eq("client_id", id)
    .is("completed_at", null)
    .maybeSingle()) as { data: CompSessionPackage | null };

  const [
    { data: allDocuments },
    { data: assignments },
    { data: minorConsent },
    { data: documentAcks },
  ] = await Promise.all([
    supabase.from("legal_documents").select("*").order("key") as unknown as Promise<{
      data: LegalDocument[] | null;
    }>,
    supabase
      .from("client_document_assignments")
      .select("*")
      .eq("client_id", id) as unknown as Promise<{
      data: ClientDocumentAssignment[] | null;
    }>,
    supabase
      .from("client_minor_consent")
      .select("*")
      .eq("client_id", id)
      .maybeSingle() as unknown as Promise<{ data: ClientMinorConsent | null }>,
    supabase
      .from("client_document_acknowledgments")
      .select("*")
      .eq("client_id", id) as unknown as Promise<{
      data: ClientDocumentAcknowledgment[] | null;
    }>,
  ]);

  const optionalDocuments = (allDocuments ?? []).filter((d) => !d.assigned_to_all);

  const externalDocUrlByPath = new Map<string, string>();
  const externalDocPaths = [
    ...new Set(
      (documentAcks ?? [])
        .map((a) => a.external_file_path)
        .filter((p): p is string => !!p)
    ),
  ];
  if (externalDocPaths.length > 0) {
    await Promise.all(
      externalDocPaths.map(async (path) => {
        const { data } = await supabase.storage
          .from("form-checks")
          .createSignedUrl(path, 3600);
        if (data?.signedUrl) externalDocUrlByPath.set(path, data.signedUrl);
      })
    );
  }

  const { data: careProfiles } = (await supabase
    .from("care_profiles")
    .select("*")
    .order("name")) as { data: CareProfile[] | null };

  const { data: programDays } =
    client.care_profile_id && currentPhase
      ? ((await supabase
          .from("program_days")
          .select(
            "id, day_number, day_label, program_day_exercises(id, position, sets, reps, tempo, superset_group, exercise_id, exercises(id, name, laterality))"
          )
          .eq("care_profile_id", client.care_profile_id)
          .eq("phase", currentPhase.phase)
          .order("day_number")) as unknown as {
          data: ProgramDayWithExercisesRow[] | null;
        })
      : { data: null };

  const programPdeIds = (programDays ?? []).flatMap((d) =>
    d.program_day_exercises.map((pde) => pde.id)
  );
  const { data: programOverrides } = programPdeIds.length
    ? ((await supabase
        .from("client_program_overrides")
        .select("*")
        .eq("client_id", id)
        .eq("active", true)
        .in("program_day_exercise_id", programPdeIds)) as unknown as {
        data: ClientProgramOverride[] | null;
      })
    : { data: [] as ClientProgramOverride[] };

  interface ExerciseOptionRow {
    id: string;
    name: string;
    movement_pattern: string | null;
    plane_of_motion: string | null;
    primary_muscle_group: string | null;
  }
  const { data: exerciseOptions } = client.care_profile_id
    ? ((await supabase
        .from("exercises")
        .select("id, name, movement_pattern, plane_of_motion, primary_muscle_group")
        .order("name")) as unknown as { data: ExerciseOptionRow[] | null })
    : { data: [] as ExerciseOptionRow[] };

  const programDayIds = (programDays ?? []).map((d) => d.id);

  // Days hidden for this client (prescribed by the track, but not
  // something she's doing with this client right now) and days that
  // exist only for this client (not part of the track at all) -- both
  // scoped to the current phase, neither touching the shared template or
  // any other client assigned to it.
  const { data: hiddenProgramDays } = programDayIds.length
    ? ((await supabase
        .from("client_hidden_program_days")
        .select("program_day_id")
        .eq("client_id", id)
        .in("program_day_id", programDayIds)) as unknown as {
        data: { program_day_id: string }[] | null;
      })
    : { data: [] as { program_day_id: string }[] };
  const hiddenDayIds = new Set((hiddenProgramDays ?? []).map((r) => r.program_day_id));

  interface ExtraProgramDay {
    id: string;
    day_number: number;
    day_label: string;
  }
  const { data: extraDays } = currentPhase
    ? ((await supabase
        .from("client_extra_program_days")
        .select("id, day_number, day_label")
        .eq("client_id", id)
        .eq("phase", currentPhase.phase)
        .order("day_number")) as unknown as { data: ExtraProgramDay[] | null })
    : { data: [] as ExtraProgramDay[] };
  const extraDayIds = (extraDays ?? []).map((d) => d.id);

  interface CustomProgramDayRow {
    id: string;
    program_day_id: string | null;
    extra_day_id: string | null;
    position: number;
    exercise_name: string;
    exercise_id: string | null;
    sets: string | null;
    reps: string | null;
    notes: string | null;
  }
  const dayFilters = [
    programDayIds.length ? `program_day_id.in.(${programDayIds.join(",")})` : null,
    extraDayIds.length ? `extra_day_id.in.(${extraDayIds.join(",")})` : null,
  ].filter((f): f is string => !!f);
  const { data: customProgramDayRows } = dayFilters.length
    ? ((await supabase
        .from("client_custom_program_days")
        .select("id, program_day_id, extra_day_id, position, exercise_name, exercise_id, sets, reps, notes")
        .eq("client_id", id)
        .or(dayFilters.join(","))
        .order("position")) as unknown as { data: CustomProgramDayRow[] | null })
    : { data: [] as CustomProgramDayRow[] };
  const customRowsByDayId = new Map<string, CustomProgramDayRow[]>();
  const extraCustomRowsByExtraDayId = new Map<string, CustomProgramDayRow[]>();
  for (const row of customProgramDayRows ?? []) {
    if (row.program_day_id) {
      const list = customRowsByDayId.get(row.program_day_id) ?? [];
      list.push(row);
      customRowsByDayId.set(row.program_day_id, list);
    } else if (row.extra_day_id) {
      const list = extraCustomRowsByExtraDayId.get(row.extra_day_id) ?? [];
      list.push(row);
      extraCustomRowsByExtraDayId.set(row.extra_day_id, list);
    }
  }

  // Freestyle sessions and structured activities (a class with real
  // exercises) already logged for this client -- lets her pull one
  // straight into the program instead of re-typing it into the custom
  // day editor, for a day that's been evolving session-to-session before
  // it's ready to be "the" plan.
  interface RecentFreestyleSession {
    id: string;
    date: string;
    day_label: string;
    entries: SessionEntry[];
  }
  const [{ data: recentFreestyleSessionRows }, { data: recentStructuredActivities }] =
    await Promise.all([
      supabase
        .from("sessions")
        .select("id, date, day_label, entries")
        .eq("client_id", id)
        .eq("session_type", "freestyle")
        .order("date", { ascending: false })
        .limit(20) as unknown as Promise<{ data: RecentFreestyleSession[] | null }>,
      supabase
        .from("activities")
        .select("id, date, type, entries")
        .eq("client_id", id)
        .order("date", { ascending: false })
        .limit(20) as unknown as Promise<{
        data: { id: string; date: string; type: string; entries: SessionEntry[] }[] | null;
      }>,
    ]);
  const recentLoggedWorkouts: {
    source: "session" | "activity";
    id: string;
    date: string;
    label: string;
    entries: SessionEntry[];
  }[] = [
    ...(recentFreestyleSessionRows ?? []).map((s) => ({
      source: "session" as const,
      id: s.id,
      date: s.date,
      label: s.day_label,
      entries: s.entries,
    })),
    ...(recentStructuredActivities ?? [])
      .filter((a) => a.entries.length > 0)
      .map((a) => ({
        source: "activity" as const,
        id: a.id,
        date: a.date,
        label: a.type,
        entries: a.entries,
      })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));
  const exerciseLibraryEntries = (exerciseOptions ?? []).map((e) => ({
    id: e.id,
    name: e.name,
    tag: exerciseTagLabel(e) || undefined,
  }));

  const sevenDaysAgo = toDateString(
    new Date(nowInBusinessTz().getTime() - 6 * 86400000)
  );
  const [
    { data: habits },
    { data: habitLogs },
    { data: symptomLogs },
    { data: nutritionLogs },
    { data: recipes },
  ] = await Promise.all([
      supabase
        .from("client_habits")
        .select("*")
        .eq("client_id", id)
        .eq("active", true)
        .order("created_at") as unknown as Promise<{ data: ClientHabit[] | null }>,
      supabase
        .from("client_habit_logs")
        .select("*")
        .eq("client_id", id)
        .gte("log_date", sevenDaysAgo) as unknown as Promise<{
        data: ClientHabitLog[] | null;
      }>,
      // RLS scopes the coach's view of this table to shared_with_coach = true
      // rows only -- nothing further to filter here.
      supabase
        .from("client_symptom_day_logs")
        .select("*, client_symptoms(name)")
        .eq("client_id", id)
        .gte("log_date", sevenDaysAgo) as unknown as Promise<{
        data: SharedSymptomDayLog[] | null;
      }>,
      supabase
        .from("client_nutrition_logs")
        .select("*")
        .eq("client_id", id)
        .order("log_date", { ascending: false })
        .limit(20) as unknown as Promise<{ data: ClientNutritionLog[] | null }>,
      supabase
        .from("client_recipes")
        .select("*")
        .eq("client_id", id)
        .eq("active", true)
        .order("created_at") as unknown as Promise<{ data: ClientRecipe[] | null }>,
    ]);

  const { data: clientNotes } = (await supabase
    .from("client_notes")
    .select("*")
    .eq("client_id", id)
    .order("created_at", { ascending: false })) as { data: ClientNote[] | null };

  const { data: milestones } = (await supabase
    .from("client_milestones")
    .select("*")
    .eq("client_id", id)
    .order("created_at", { ascending: false })) as { data: ClientMilestone[] | null };

  const pendingCount = (requests ?? []).filter(
    (r) => r.status === "pending"
  ).length;
  const sessionsUsed = sessions?.length ?? 0;

  return (
    <div className="space-y-6">
      <MarkViewed clientId={id} />
      <BackLink href="/coach/roster">← Back to roster</BackLink>

      <PhaseBanner
        phase={currentPhase?.phase ?? "n/a"}
        title={client.is_test ? `${client.name} (TEST)` : client.name}
        subtitle={client.care_profiles?.name ?? "No care profile set"}
      />

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/coach/clients/${id}?tab=${t.id}`}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              tab === t.id ? "bg-rose text-white" : "text-gray hover:text-ink"
            }`}
          >
            {t.label}
            {t.id === "requests" && pendingCount > 0 ? (
              <span className="ml-1.5 rounded-full bg-white/20 px-1.5 text-xs">
                {pendingCount}
              </span>
            ) : null}
          </Link>
        ))}
      </div>

      {tab === "overview" && (
        <Overview
          client={client}
          currentPhase={currentPhase}
          sessionsUsed={sessionsUsed}
          allSessions={sessions ?? []}
          recentSessions={sessions?.slice(0, 3) ?? []}
          measurements={measurements ?? []}
          latestServiceCheckin={serviceCheckins?.[0] ?? null}
          schedules={schedules ?? []}
          payments={payments ?? []}
          occurrences={occurrences ?? []}
          checkins={checkins ?? []}
          activities={activities ?? []}
          notes={clientNotes ?? []}
        />
      )}
      {tab === "profile" && (
        <ProfileTab
          client={client}
          intake={clientIntake}
          careProfiles={careProfiles ?? []}
          milestones={milestones ?? []}
          otherClients={otherClients ?? []}
          flagOverrides={flagOverrides ?? []}
          pushSubscriptions={pushSubscriptions}
        />
      )}
      {tab === "documents" && (
        <DocumentsTab
          clientId={id}
          allDocuments={allDocuments ?? []}
          optionalDocuments={optionalDocuments}
          assignments={assignments ?? []}
          acks={documentAcks ?? []}
          minorConsent={minorConsent}
          externalDocUrlByPath={externalDocUrlByPath}
        />
      )}
      {tab === "program" && (
        <ProgramTab
          clientId={id}
          clientName={client.name}
          trackName={client.care_profiles?.name ?? null}
          currentPhase={currentPhase}
          programDays={programDays ?? []}
          overrides={programOverrides ?? []}
          exerciseLibrary={exerciseLibraryEntries}
          customRowsByDayId={customRowsByDayId}
          hiddenDayIds={hiddenDayIds}
          extraDays={extraDays ?? []}
          extraCustomRowsByExtraDayId={extraCustomRowsByExtraDayId}
          recentLoggedWorkouts={recentLoggedWorkouts}
          recentSessions={sessions ?? []}
          sessionMode={client.session_mode}
          programLastUpdatedAt={client.program_last_updated_at}
        />
      )}
      {tab === "log" && (
        <LogTab
          clientId={id}
          sessions={sessions ?? []}
          activities={activities ?? []}
          supabase={supabase}
          habits={habits ?? []}
          habitLogs={habitLogs ?? []}
          nutritionLogs={nutritionLogs ?? []}
          recipes={recipes ?? []}
          foodCautions={foodCautions(clientIntake, minorConsent)}
          symptomLogs={symptomLogs ?? []}
          symptomTrackerEnabled={client.symptom_tracker_enabled}
          replyByItemKey={replyByItemKey}
          exerciseLibrary={exerciseLibraryEntries}
          currentPhase={currentPhase}
        />
      )}
      {tab === "attendance" && (
        <AttendanceTab
          clientId={id}
          schedules={schedules ?? []}
          occurrences={occurrences ?? []}
          sessions={sessions ?? []}
          paymentSchedule={client.payment_schedule}
        />
      )}
      {tab === "checkins" && (
        <CheckinsTab clientId={id} checkins={checkins ?? []} />
      )}
      {tab === "measurements" && (
        <MeasurementsTab
          clientId={id}
          measurements={measurements ?? []}
          serviceCheckins={serviceCheckins ?? []}
          progressPhotos={progressPhotos ?? []}
          progressPhotoUrlByPath={progressPhotoUrlByPath}
        />
      )}
      {tab === "requests" && (
        <RequestsTab clientId={id} requests={requests ?? []} payments={payments ?? []} />
      )}
      {tab === "payments" && (
        <PaymentsTab
          clientId={id}
          payments={payments ?? []}
          compPackage={activeCompPackage}
        />
      )}
    </div>
  );
}

function Overview({
  client,
  currentPhase,
  sessionsUsed,
  allSessions,
  recentSessions,
  measurements,
  latestServiceCheckin,
  schedules,
  payments,
  occurrences,
  checkins,
  activities,
  notes,
}: {
  client: Client;
  currentPhase: ClientPhaseHistory | null;
  sessionsUsed: number;
  allSessions: TrainingSession[];
  recentSessions: TrainingSession[];
  measurements: Measurement[];
  latestServiceCheckin: ServiceCheckin | null;
  schedules: ClientSchedule[];
  payments: Payment[];
  occurrences: SessionOccurrence[];
  checkins: Checkin[];
  activities: Activity[];
  notes: ClientNote[];
}) {
  const allotted = client.sessions_allotted;
  const nextSession = nextSessionForClient(schedules, occurrences);
  const today = toDateString(new Date());
  const unpaid = payments.filter((p) => !p.paid_on && !p.waived_on);
  const nextDue = unpaid.sort((a, b) => a.due_date.localeCompare(b.due_date))[0] ?? null;
  const payAsYouGo =
    client.payment_schedule === "pay_as_you_go"
      ? payAsYouGoStatus(allSessions[0]?.payment_status)
      : null;

  const fourWeeksAgo = new Date();
  fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28);
  // Session consistency is specifically about showing up to coached
  // time -- solo workouts and other self-driven activity are tracked
  // separately below, not folded into this number.
  const recentCount = allSessions.filter(
    (s) => s.coached && new Date(s.date) >= fourWeeksAgo
  ).length;
  const expectedCount = client.monthly_checkin ? 0 : (client.days_per_week ?? 3) * 4;
  const consistencyPct =
    expectedCount > 0
      ? Math.min(100, Math.round((recentCount / expectedCount) * 100))
      : null;

  const selfDrivenCount =
    allSessions.filter((s) => !s.coached && new Date(s.date) >= fourWeeksAgo)
      .length +
    activities.filter((a) => new Date(a.date) >= fourWeeksAgo).length;

  const latestMeasurement = measurements[0] ?? null;
  const previousMeasurement = measurements[1] ?? null;

  const lastTrackedDate = [...checkins.map((c) => c.date), ...activities.map((a) => a.date)]
    .sort()
    .at(-1);
  const daysSinceLastCheckinOrActivity = lastTrackedDate
    ? Math.floor(
        (new Date(today).getTime() - new Date(lastTrackedDate).getTime()) /
          (1000 * 60 * 60 * 24)
      )
    : null;

  const daysSinceProgramUpdate = client.program_last_updated_at
    ? Math.floor(
        (new Date(today).getTime() -
          new Date(client.program_last_updated_at).getTime()) /
          (1000 * 60 * 60 * 24)
      )
    : null;
  // Same 14-day staleness threshold as the weekly digest (/coach/digest).
  const programStale = daysSinceProgramUpdate === null || daysSinceProgramUpdate >= 14;

  const risk = computeCancellationRisk({
    recentOccurrenceStatuses: occurrences
      .filter((o) => o.status !== "scheduled")
      .map((o) => o.status),
    daysSinceLastCheckinOrActivity,
    hasOverduePayment: unpaid.some((p) => p.due_date < today),
    consistencyPct,
    latestServiceCheckinSatisfaction: latestServiceCheckin?.satisfaction ?? null,
  });

  const boundAddNote = addClientNote.bind(null, client.id);
  const boundSetGoals = submitCheckin.bind(null, client.id);
  const priorityNotes = notes.filter((n) => n.priority);
  const otherNotes = notes.filter((n) => !n.priority);

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <p className="text-sm font-medium text-gray">
          Notes{" "}
          <span className="font-normal text-gray/70">
            (running log — separate from per-session notes)
          </span>
        </p>
        <form action={boundAddNote} className="space-y-2">
          <Textarea
            name="note"
            rows={2}
            placeholder="Anything worth remembering — injuries, preferences, progress..."
          />
          <div className="flex items-center justify-between">
            <Checkbox name="priority" label="Flag as high-priority" />
            <Button type="submit" variant="secondary">
              Add
            </Button>
          </div>
        </form>
        {priorityNotes.length > 0 ? (
          <div className="space-y-2">
            {priorityNotes.map((n) => (
              <div
                key={n.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-pink/40 bg-pink/5 px-3 py-2"
              >
                <div>
                  <Badge tone="pink">Priority</Badge>
                  <p className="mt-1 text-sm text-ink">{n.note}</p>
                  <p className="mt-0.5 text-xs text-gray">
                    {new Date(n.created_at).toLocaleDateString()}
                  </p>
                </div>
                <form
                  action={async () => {
                    "use server";
                    await deleteClientNote(client.id, n.id);
                  }}
                >
                  <button
                    type="submit"
                    className="shrink-0 text-xs text-gray hover:text-pink"
                  >
                    Delete
                  </button>
                </form>
              </div>
            ))}
          </div>
        ) : null}
        {otherNotes.length > 0 ? (
          <Collapsible label={`${otherNotes.length} note${otherNotes.length > 1 ? "s" : ""}`}>
            <div className="space-y-2">
              {otherNotes.map((n) => (
                <div
                  key={n.id}
                  className="flex items-start justify-between gap-2 rounded-lg bg-cream px-3 py-2"
                >
                  <div>
                    <p className="text-sm text-ink">{n.note}</p>
                    <p className="mt-0.5 text-xs text-gray">
                      {new Date(n.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <form
                    action={async () => {
                      "use server";
                      await deleteClientNote(client.id, n.id);
                    }}
                  >
                    <button
                      type="submit"
                      className="shrink-0 text-xs text-gray hover:text-pink"
                    >
                      Delete
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </Collapsible>
        ) : null}
      </Card>

      {risk.isHighRisk ? (
        <Card className="border-pink/40 bg-pink/5">
          <p className="text-sm font-medium text-ink">
            <Heart className="mr-1" />
            High cancellation risk
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-gray">
            {risk.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Card>
      ) : null}

      {currentPhase ? (
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray">
                Cycle {currentPhase.cycle_number} · {phaseInfo(currentPhase.phase).name}
              </p>
              <p className="mt-1 text-2xl font-semibold text-ink">
                Week {weekInPhase(currentPhase.started_on)}
                <span className="text-base font-normal text-gray">
                  {" "}
                  (planned {currentPhase.planned_weeks})
                </span>
              </p>
            </div>
            <form
              action={async () => {
                "use server";
                await advancePhase(client.id);
              }}
            >
              <Button type="submit" variant="secondary">
                {currentPhase.phase === "4" ? "Start new cycle" : "Advance phase"}
              </Button>
            </form>
          </div>
          <form
            action={async (formData: FormData) => {
              "use server";
              const phase = String(formData.get("phase") ?? "") as
                | "1"
                | "2"
                | "3"
                | "4";
              if (phase) await setClientPhase(client.id, phase);
            }}
            className="mt-4 flex flex-wrap items-end gap-2 border-t border-grayLt pt-4"
          >
            <div className="flex-1">
              <label className="mb-1 block text-sm font-medium text-ink">
                Move to a different phase
              </label>
              <Select name="phase" defaultValue="" required>
                <option value="" disabled>
                  Choose a phase...
                </option>
                {PHASES.filter((p) => p.id !== "n/a").map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" variant="secondary">
              Set phase
            </Button>
          </form>
        </Card>
      ) : (
        <EmptyState
          title="No active phase"
          body="This client isn't on a care profile with phase tracking yet."
        />
      )}

      {client.self_led ? (
        <Card className="border-gold/40 bg-gold/5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-gray">
              <Heart className="mr-1" />
              Self-Led — last checked in
            </p>
            <Badge tone="gold">Self-Led</Badge>
          </div>
          <p className="mt-1 text-lg font-semibold text-ink">
            {client.self_led_last_checkin ?? "Never yet"}
          </p>
          <form
            action={async (formData: FormData) => {
              "use server";
              await logSelfLedCheckin(client.id, formData);
            }}
            className="mt-3 space-y-2"
          >
            <Textarea
              name="note"
              rows={2}
              placeholder="What'd you hear from them? (optional — adds to Notes)"
            />
            <Button type="submit" variant="secondary">
              Mark checked in today
            </Button>
          </form>
        </Card>
      ) : null}

      {client.session_mode === "virtual" ? (
        <Card>
          <p className="text-sm font-medium text-gray">Online coaching</p>
          <div className="mt-2 flex items-center justify-between">
            <div>
              <p className="text-xs text-gray">Program last updated</p>
              <p
                className={`text-base font-semibold ${
                  programStale ? "text-pink" : "text-ink"
                }`}
              >
                {client.program_last_updated_at
                  ? `${daysSinceProgramUpdate} day${daysSinceProgramUpdate === 1 ? "" : "s"} ago`
                  : "Never"}
              </p>
            </div>
            <form
              action={async () => {
                "use server";
                await touchProgramUpdated(client.id);
              }}
            >
              <Button type="submit" variant="secondary">
                Mark updated today
              </Button>
            </form>
          </div>
          <div className="mt-3 border-t border-grayLt pt-3">
            <p className="text-xs text-gray">Last check-in or activity</p>
            <p className="text-base font-semibold text-ink">
              {daysSinceLastCheckinOrActivity === null
                ? "Never"
                : daysSinceLastCheckinOrActivity === 0
                  ? "Today"
                  : `${daysSinceLastCheckinOrActivity} day${daysSinceLastCheckinOrActivity === 1 ? "" : "s"} ago`}
            </p>
            {client.user_id ? (
              <form
                action={async (formData: FormData) => {
                  "use server";
                  await sendTrackingNudge(client.id, formData);
                }}
                className="mt-2 flex flex-wrap items-center gap-2"
              >
                <Input
                  name="message"
                  placeholder="Optional custom message..."
                  className="max-w-xs"
                />
                <Button type="submit" variant="secondary">
                  Nudge to track
                </Button>
              </form>
            ) : null}
          </div>
          <Link
            href="/coach/digest"
            className="mt-3 inline-block text-sm text-rose hover:underline"
          >
            Open weekly digest →
          </Link>
        </Card>
      ) : (
        <Card>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray">Next session</p>
              {nextSession ? (
                <p className="mt-1 text-lg font-semibold text-ink">
                  {nextSession.timeOfDay
                    ? formatSchedule(nextSession.dayOfWeek, nextSession.timeOfDay, nextSession.cadence)
                    : `${DAY_NAMES[nextSession.dayOfWeek]}, ${nextSession.date}`}
                  {nextSession.label ? ` · ${nextSession.label}` : ""}{" "}
                  <Badge tone={nextSession.isOneOff ? "teal" : "gray"}>
                    {nextSession.isOneOff ? "One-off" : "Recurring"}
                  </Badge>
                </p>
              ) : (
                <p className="mt-1 text-sm text-gray">
                  No recurring schedule set.
                </p>
              )}
            </div>
            <Link
              href={`/coach/clients/${client.id}/schedule`}
              className="shrink-0 text-sm text-gray hover:text-ink"
            >
              Manage
            </Link>
          </div>
        </Card>
      )}

      {nextDue ? (
        <Card className={nextDue.due_date < today ? "border-pink/40 bg-pink/5" : ""}>
          <p className="text-sm font-medium text-gray">
            {nextDue.due_date < today ? "Payment overdue" : "Payment due"}
          </p>
          <p className="mt-1 text-lg font-semibold text-ink">
            ${Number(nextDue.amount).toFixed(2)}
            <span className="text-base font-normal text-gray">
              {" "}
              — {nextDue.description}, due {nextDue.due_date}
            </span>
          </p>
        </Card>
      ) : null}

      {payAsYouGo ? (
        <Card className={payAsYouGo.tone === "pink" ? "border-pink/40 bg-pink/5" : ""}>
          <p className="text-sm font-medium text-gray">Payment status</p>
          <p className="mt-1 flex items-center gap-2">
            <Badge tone={payAsYouGo.tone}>{payAsYouGo.label}</Badge>
            <span className="text-sm text-gray">
              Based on the most recent logged session — set it each time from
              Log Session.
            </span>
          </p>
        </Card>
      ) : null}

      <Card>
        <p className="text-sm font-medium text-gray">Sessions</p>
        {allotted ? (
          <>
            <p className="mt-1 text-2xl font-semibold text-ink">
              {sessionsUsed} / {allotted}
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-grayLt">
              <div
                className="h-full rounded-full bg-rose"
                style={{
                  width: `${Math.min(100, (sessionsUsed / allotted) * 100)}%`,
                }}
              />
            </div>
          </>
        ) : (
          <p className="mt-1 text-2xl font-semibold text-ink">
            {sessionsUsed} logged
          </p>
        )}
      </Card>

      {client.pro_bono ? (
        <Card className="border-rose/30 bg-rose/5">
          <p className="text-sm font-medium text-gray">
            <Heart className="mr-1" />
            GBTC value
          </p>
          {client.pro_bono_rate ? (
            <p className="mt-1 text-2xl font-semibold text-ink">
              ${(sessionsUsed * client.pro_bono_rate).toFixed(2)}
              <span className="ml-2 text-sm font-normal text-gray">
                {sessionsUsed} sessions × ${client.pro_bono_rate.toFixed(2)}
              </span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-gray">
              Set a value per session on this client&apos;s Profile tab to
              see the total value of this work.
            </p>
          )}
        </Card>
      ) : null}

      <Card>
        <p className="text-sm font-medium text-gray">
          Session consistency (last 4 weeks)
        </p>
        <p className="text-xs text-gray">Showing up to coached time</p>
        {consistencyPct !== null ? (
          <>
            <p className="mt-1 text-2xl font-semibold text-ink">
              {consistencyPct}%
            </p>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-grayLt">
              <div
                className="h-full rounded-full bg-rose"
                style={{ width: `${consistencyPct}%` }}
              />
            </div>
          </>
        ) : (
          <p className="mt-1 text-sm text-gray">
            Set a weekly schedule to track this.
          </p>
        )}
      </Card>

      <Card>
        <p className="text-sm font-medium text-gray">
          Self-driven consistency (last 4 weeks)
        </p>
        <p className="text-xs text-gray">
          Solo workouts and other activity they logged on their own
        </p>
        <p className="mt-1 text-2xl font-semibold text-ink">
          {selfDrivenCount} logged
        </p>
      </Card>

      <Card>
        <p className="text-sm font-medium text-gray">Weekly goals</p>
        <p className="text-xs text-gray">
          Feed their dashboard&apos;s movement and nutrition circles. Leave
          blank to fall back to the default
          {schedules.length > 0
            ? ` (${schedules.length} session${schedules.length === 1 ? "" : "s"}/week, from their standing schedule)`
            : ""}
          .
        </p>
        <form action={boundSetGoals} className="mt-2 grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">
              In-person / week
            </label>
            <Input
              name="weekly_inperson_goal"
              type="number"
              min={0}
              step={1}
              defaultValue={client.weekly_inperson_goal ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">
              Solo workouts / week
            </label>
            <Input
              name="weekly_solo_goal"
              type="number"
              min={0}
              step={1}
              defaultValue={client.weekly_solo_goal ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink">
              Meals logged / day
            </label>
            <Input
              name="nutrition_goal"
              type="number"
              min={0}
              step={1}
              defaultValue={client.nutrition_goal ?? ""}
            />
          </div>
          <Button type="submit" variant="secondary" className="col-span-3">
            Save goals
          </Button>
        </form>
      </Card>

      <Card>
        <p className="text-sm font-medium text-gray">Latest measurement</p>
        {latestMeasurement ? (
          <>
            <p className="mt-1 text-sm text-gray">{latestMeasurement.date}</p>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
              <DeltaField
                label="Weight"
                value={latestMeasurement.weight}
                previous={previousMeasurement?.weight ?? null}
                unit="lb"
              />
              <DeltaField
                label="Waist"
                value={latestMeasurement.waist}
                previous={previousMeasurement?.waist ?? null}
                unit="in"
              />
              <DeltaField
                label="Hips"
                value={latestMeasurement.hips}
                previous={previousMeasurement?.hips ?? null}
                unit="in"
              />
            </dl>
          </>
        ) : (
          <p className="mt-1 text-sm text-gray">
            No measurements logged yet.
          </p>
        )}
      </Card>

      <Card>
        <p className="text-sm font-medium text-gray">Service check-in</p>
        {latestServiceCheckin ? (
          <p className="mt-1 text-2xl font-semibold text-ink">
            {latestServiceCheckin.satisfaction ?? "—"}/5{" "}
            <span className="text-base font-normal text-gray">
              on {latestServiceCheckin.date}
            </span>
          </p>
        ) : (
          <p className="mt-1 text-sm text-gray">
            No service check-in yet.
          </p>
        )}
        <p className="mt-2 text-xs text-gray">{nextWindowLabel()}</p>
      </Card>

      {client.notes ? (
        <Card>
          <p className="text-sm font-medium text-gray">Coach notes</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-ink">
            {client.notes}
          </p>
        </Card>
      ) : null}

      <div>
        <p className="mb-2 text-sm font-medium text-gray">Recent sessions</p>
        {recentSessions.length === 0 ? (
          <EmptyState
            title="No sessions logged yet"
            body="Log the first session to start tracking progress."
          />
        ) : (
          <div className="space-y-2">
            {recentSessions.map((s) => (
              <Card key={s.id}>
                <div className="flex items-center justify-between">
                  <p className="font-medium text-ink">{s.day_label}</p>
                  <p className="text-sm text-gray">{s.date}</p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const OVERRIDABLE_FLAG_LABEL: Record<ClientFlagOverride["flag_key"], string> = {
  inactive: "Inactive",
  high_risk: "High risk",
  session_not_logged: "Session not logged",
  self_led_no_checkin: "No self-led check-in",
};

function ProfileTab({
  client,
  intake,
  careProfiles,
  milestones,
  otherClients,
  flagOverrides,
  pushSubscriptions,
}: {
  client: Client;
  intake: ClientIntake | null;
  careProfiles: CareProfile[];
  milestones: ClientMilestone[];
  otherClients: { id: string; name: string }[];
  flagOverrides: ClientFlagOverride[];
  pushSubscriptions: { id: string; user_agent: string | null; created_at: string }[];
}) {
  const currentPartner = otherClients.find((c) => c.id === client.partner_client_id);
  const today = toDateString(new Date());
  const activeOverrides = flagOverrides.filter((o) => !o.until_date || o.until_date >= today);
  return (
    <div className="space-y-4">
      <Card className="space-y-1">
        <p className="font-medium text-rose">Push notifications</p>
        {pushSubscriptions.length === 0 ? (
          <p className="text-sm text-gray">
            No device has ever registered for push notifications. They&apos;ll
            still need to tap &quot;Turn on notifications&quot; inside the app
            itself (not just allow it in their phone&apos;s system settings) —
            that&apos;s what actually creates a working registration. If they
            removed and re-added the app to their Home Screen, any earlier
            registration is gone and they need to turn it on again.
          </p>
        ) : (
          <p className="text-sm text-gray">
            {pushSubscriptions.length} device{pushSubscriptions.length === 1 ? "" : "s"}{" "}
            registered — most recent {pushSubscriptions[0].created_at.slice(0, 10)}
            {pushSubscriptions[0].user_agent
              ? ` (${pushSubscriptions[0].user_agent.slice(0, 60)})`
              : ""}
            . If they&apos;re still not getting pushes, the registration itself
            is fine — the problem is elsewhere (push delivery config, or the
            device silencing it at the OS level).
          </p>
        )}
      </Card>
      <Card className="space-y-4">
        <p className="font-medium text-rose">Basic information</p>
        <form
          action={async (formData: FormData) => {
            "use server";
            await updateClientProfile(client.id, formData);
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Full name
            </label>
            <Input name="name" required defaultValue={client.name} />
          </div>
          <CareProfilePicker
            careProfiles={careProfiles}
            defaultValue={client.care_profile_id ?? undefined}
            required={false}
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Preferred name
              </label>
              <Input
                name="preferred_name"
                defaultValue={client.preferred_name ?? ""}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Date of birth
              </label>
              <Input
                name="date_of_birth"
                type="date"
                defaultValue={client.date_of_birth ?? ""}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Phone
              </label>
              <Input name="phone" defaultValue={client.phone ?? ""} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Email
              </label>
              <Input name="email" defaultValue={client.email ?? ""} />
            </div>
          </div>

          <p className="pt-2 text-sm font-medium text-gray">
            Emergency contact
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Name
              </label>
              <Input
                name="emergency_contact_name"
                defaultValue={client.emergency_contact_name ?? ""}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Phone
              </label>
              <Input
                name="emergency_contact_phone"
                defaultValue={client.emergency_contact_phone ?? ""}
              />
            </div>
          </div>

          <p className="pt-2 text-sm font-medium text-gray">
            Physician / provider
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Name
              </label>
              <Input
                name="physician_name"
                defaultValue={client.physician_name ?? ""}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Phone
              </label>
              <Input
                name="physician_phone"
                defaultValue={client.physician_phone ?? ""}
              />
            </div>
          </div>

          <p className="pt-2 text-sm font-medium text-gray">
            Program overview
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Start date
              </label>
              <Input
                name="start_date"
                type="date"
                defaultValue={client.start_date ?? ""}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Payment schedule
              </label>
              <Select
                name="payment_schedule"
                defaultValue={client.payment_schedule ?? ""}
              >
                <option value="">— Choose one —</option>
                <option value="pay_as_you_go">Pay-as-you-go</option>
                <option value="monthly">Monthly client</option>
              </Select>
              <p className="mt-1 text-xs text-gray">
                {client.late_cancel_free_remaining ??
                  lateCancellationFreeAllotment(client.payment_schedule)}{" "}
                free late cancellation
                {(client.late_cancel_free_remaining ??
                  lateCancellationFreeAllotment(client.payment_schedule)) === 1
                  ? ""
                  : "s"}{" "}
                left this cycle — resets after 16 weeks with no late
                cancellation.
              </p>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Session mode
            </label>
            <Select
              name="session_mode"
              defaultValue={client.session_mode ?? ""}
            >
              <option value="">— Choose one —</option>
              <option value="in_person">In-person</option>
              <option value="virtual">Virtual (async programming)</option>
            </Select>
            <p className="mt-1 text-xs text-gray">
              Virtual clients get a &quot;program last updated&quot; card
              when they have no session booked, and no session reminders
              while none is scheduled. Video sessions below work for
              either mode.
            </p>
            <div className="mt-3">
              <Checkbox
                name="self_led"
                label="Self-Led (standalone program, no ongoing coaching)"
                defaultChecked={client.self_led}
              />
              <p className="mt-1 text-xs text-gray">
                For someone who bought the self-led program — pair with
                Virtual mode. Flags on the Motherboard if you haven&apos;t
                checked in on them in a while.
              </p>
            </div>
            <div className="mt-3">
              <Checkbox
                name="flex_scheduling"
                label="Flex scheduling (no standing weekly time, books week to week)"
                defaultChecked={client.flex_scheduling}
              />
              <p className="mt-1 text-xs text-gray">
                Shows as &quot;Flex&quot; on the roster. Booking them fresh
                most weeks is on you rather than a standing slot — worth
                reflecting in the session rate below if that&apos;s worth
                something to you.
              </p>
            </div>
            <div className="mt-2">
              <Checkbox
                name="video_sessions_enabled"
                label="Video session add-on enabled"
                defaultChecked={client.video_sessions_enabled}
              />
              <p className="mt-1 text-xs text-gray">
                Lets this client book and pay for one-off video sessions
                from their side, regardless of session mode.
              </p>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Timezone
            </label>
            <Select name="timezone" defaultValue={client.timezone ?? "America/Chicago"}>
              {US_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-gray">
              Session times shown to this client (schedule, reminder
              emails) convert to their timezone if it&apos;s not yours.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Primary goal
            </label>
            <Input name="primary_goal" defaultValue={client.primary_goal ?? ""} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Secondary goal
            </label>
            <Input
              name="secondary_goal"
              defaultValue={client.secondary_goal ?? ""}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Key health notes{" "}
              <span className="font-normal text-gray">
                (flags, limitations, medications)
              </span>
            </label>
            <Textarea
              name="key_health_notes"
              rows={3}
              defaultValue={client.key_health_notes ?? ""}
            />
          </div>

          <Checkbox
            name="symptom_tracker_enabled"
            label="Enable the optional symptom tracker for this client"
            defaultChecked={client.symptom_tracker_enabled}
          />

          <CalorieGoalField
            defaultEnabled={client.calorie_goal_enabled}
            defaultGoal={client.daily_calorie_goal}
          />

          <div className="max-w-[12rem]">
            <label className="mb-1 block text-sm font-medium text-ink">
              Negotiated session rate{" "}
              <span className="font-normal text-gray">(optional)</span>
            </label>
            <Input
              name="session_rate"
              type="number"
              step="0.01"
              min="0"
              placeholder="e.g. 30"
              defaultValue={client.session_rate ?? ""}
            />
            <p className="mt-1 text-xs text-gray">
              Leave blank for your standard rate. Use this for friends &amp;
              family pricing, a shorter session, or any other one-off deal —
              it&apos;s never shown to clients or offered as a sign-up
              option, it just pre-fills the amount when you add a payment
              for them.
            </p>
          </div>

          <div>
            <Checkbox
              name="pro_bono"
              label="GBTC client (Give Back To Community)"
              defaultChecked={client.pro_bono}
            />
            <p className="mt-1 text-xs text-gray">
              Stops payment reminder emails and late-cancellation fees for
              this client entirely. Set a per-session value below to track
              what this work is worth even though nothing&apos;s charged.
            </p>
            <div className="mt-2 max-w-[10rem]">
              <label className="mb-1 block text-xs font-medium text-ink">
                Value per session
              </label>
              <Input
                name="pro_bono_rate"
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 90"
                defaultValue={client.pro_bono_rate ?? ""}
              />
            </div>
          </div>

          <div>
            <Checkbox
              name="is_test"
              label="Test profile"
              defaultChecked={client.is_test}
            />
            <p className="mt-1 text-xs text-gray">
              For your own QA/demo use. Excluded from roster and finances
              stats (GBTC impact, monthly check-in nudges, etc.) —
              everything else about the profile still works normally.
            </p>
          </div>

          <Button type="submit">Save</Button>
        </form>
      </Card>

      <Card className="space-y-2">
        <p className="font-medium text-ink">Booking partner</p>
        <p className="text-sm text-gray">
          For two separate clients who always train together (own program,
          own goals, own everything else) but book, reschedule, and cancel
          as one — booking, rescheduling, or cancelling either of them
          automatically does the same for the other. This doesn&apos;t
          touch their existing schedule, only future changes from either
          side.
        </p>
        <form
          action={async (formData: FormData) => {
            "use server";
            const partnerId = String(formData.get("partner_client_id") ?? "") || null;
            await setClientPartner(client.id, partnerId);
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <Select name="partner_client_id" defaultValue={client.partner_client_id ?? ""}>
            <option value="">No booking partner</option>
            {otherClients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary">
            Save
          </Button>
        </form>
        {currentPartner ? (
          <p className="text-xs text-gray">
            Currently paired with {currentPartner.name}.
          </p>
        ) : null}
      </Card>

      <Card className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-medium text-ink">Membership hold (pause)</p>
          {client.hold_started_at ? (
            client.hold_retainer_waived ? (
              <Badge tone="teal">permanent — no charge</Badge>
            ) : (
              (() => {
                const freeUntil = new Date(client.hold_started_at!);
                freeUntil.setUTCDate(freeUntil.getUTCDate() + FREE_HOLD_DAYS);
                const stillFree = toDateString(freeUntil) > toDateString(new Date());
                return (
                  <Badge tone={stillFree ? "teal" : "gold"}>
                    {stillFree
                      ? `free until ${toDateString(freeUntil)}`
                      : "retainer billing active"}
                  </Badge>
                );
              })()
            )
          ) : null}
        </div>
        <p className="text-sm text-gray">
          {client.hold_started_at
            ? client.hold_retainer_waived
              ? "No standing sessions, keeps their app access and reserves their spot -- marked permanent, so the weekly retainer never kicks in for this hold."
              : `No standing sessions, but keeps their app access and reserves their spot. Free for the first ${FREE_HOLD_DAYS} days -- a flat $${RETAINER_FEE_PER_WEEK}/week retainer starts automatically if the hold runs longer than that.`
            : `No standing sessions, but keeps their app access and reserves their spot -- free for up to ${FREE_HOLD_DAYS} days. A flat $${RETAINER_FEE_PER_WEEK}/week retainer kicks in automatically only if it runs longer than that.`}
        </p>
        <form
          action={async () => {
            "use server";
            if (client.hold_started_at) {
              await endClientHold(client.id);
            } else {
              await startClientHold(client.id);
            }
          }}
        >
          <Button type="submit" variant="secondary">
            {client.hold_started_at ? "End hold" : "Start hold"}
          </Button>
        </form>
        {client.hold_started_at ? (
          <form
            action={async () => {
              "use server";
              await setHoldRetainerWaived(client.id, !client.hold_retainer_waived);
            }}
            className="flex items-center justify-between gap-2 border-t border-grayLt pt-2"
          >
            <span className="text-sm text-ink">
              {client.hold_retainer_waived
                ? "Marked as a permanent, free hold."
                : "Make this hold permanent and free (never bill the retainer)?"}
            </span>
            <Button type="submit" variant="secondary">
              {client.hold_retainer_waived ? "Undo — bill normally" : "Make permanent"}
            </Button>
          </form>
        ) : null}
      </Card>

      <Card className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="font-medium text-ink">Monthly check-in</p>
          {client.monthly_checkin ? <Badge tone="teal">active</Badge> : null}
        </div>
        <p className="text-sm text-gray">
          {client.monthly_checkin
            ? "In person, pay-as-you-go, no standing weekly schedule or recurring access fee -- book and bill each visit like any one-off session. The dashboard, roster, and tracking nudges give her a longer runway before flagging her as quiet, since once a month is the plan."
            : "For a client dropping to roughly once a month in person for measurements/updates, paying per visit -- no ongoing access fee. Switches her to in-person/pay-as-you-go, deactivates her standing weekly schedule, and stops the usual weekly-cadence flags/nudges from firing on her between visits."}
        </p>
        {client.monthly_checkin ? (
          <form
            action={async () => {
              "use server";
              await switchClientToFullCoaching(client.id);
            }}
          >
            <Button type="submit" variant="secondary">
              Switch back to regular coaching
            </Button>
          </form>
        ) : (
          <form
            action={async () => {
              "use server";
              await switchClientToMonthlyCheckIn(client.id);
            }}
          >
            <ConfirmButton
              type="submit"
              variant="secondary"
              confirmText={`Switch ${client.name} to in-person, pay-as-you-go, once-a-month check-ins? This deactivates her standing weekly schedule -- you'll book each visit as a one-off.`}
            >
              Switch to monthly check-in
            </ConfirmButton>
          </form>
        )}
      </Card>

      <Card className="space-y-3">
        <p className="font-medium text-ink">Roster flags</p>
        <p className="text-sm text-gray">
          Dismiss a flag you already know the story behind (a known
          vacation, something you&apos;re tracking outside the app) --
          it&apos;ll show on the roster as overridden, with your reason,
          instead of nagging you every time.
        </p>
        {activeOverrides.length > 0 ? (
          <div className="space-y-2">
            {activeOverrides.map((o) => (
              <div
                key={o.id}
                className="flex items-start justify-between gap-2 rounded-lg bg-cream px-3 py-2"
              >
                <div>
                  <p className="text-sm font-medium text-ink">
                    {OVERRIDABLE_FLAG_LABEL[o.flag_key]}
                  </p>
                  <p className="text-sm text-gray">{o.reason}</p>
                  <p className="text-xs text-gray">
                    {o.until_date ? `Until ${o.until_date}` : "No end date set"}
                  </p>
                </div>
                <form
                  action={async () => {
                    "use server";
                    await clearFlagOverride(client.id, o.id);
                  }}
                >
                  <button type="submit" className="shrink-0 text-xs text-gray hover:text-pink">
                    Clear
                  </button>
                </form>
              </div>
            ))}
          </div>
        ) : null}
        <form
          action={async (formData: FormData) => {
            "use server";
            await addFlagOverride(client.id, formData);
          }}
          className="space-y-2"
        >
          <Select name="flag_key" defaultValue="" required>
            <option value="" disabled>
              Which flag?
            </option>
            {Object.entries(OVERRIDABLE_FLAG_LABEL).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
          <Textarea name="reason" rows={2} required placeholder="Why -- e.g. on vacation until the 14th" />
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                Until (optional)
              </label>
              <Input name="until_date" type="date" />
            </div>
            <Button type="submit" variant="secondary">
              Dismiss flag
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-3">
        <p className="text-sm font-medium text-gray">Milestones</p>
        <MilestonesSection clientId={client.id} milestones={milestones} />
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-gray">
          Intake questionnaire
        </p>
        {intake?.submitted_at ? (
          <ClientIntakeSummary intake={intake} />
        ) : (
          <EmptyState
            title="Not submitted yet"
            body="The client hasn't filled out their intake questionnaire yet."
          />
        )}
      </div>

      <Card className="space-y-2">
        <p className="font-medium text-ink">Export their data</p>
        <p className="text-sm text-gray">
          A full text export of everything tracked for {client.name} —
          worth pulling before archiving someone, or any time they ask
          for a copy of their own records.
        </p>
        <a
          href={`/api/coach/clients/${client.id}/export`}
          className="inline-block rounded-xl border border-grayLt bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-bg"
        >
          Download {client.name}&apos;s data
        </a>
      </Card>

      <Card className="space-y-2 border-pink/40">
        <p className="font-medium text-pink">Danger zone</p>
        <p className="text-sm text-gray">
          Archiving removes {client.name} from your active roster. Nothing
          is deleted — all their history stays intact, and you can restore
          them anytime from the archived list.
        </p>
        <form
          action={async () => {
            "use server";
            await archiveClient(client.id);
          }}
        >
          <Button type="submit" variant="danger">
            Archive this client
          </Button>
        </form>
      </Card>
    </div>
  );
}

function DocumentsTab({
  clientId,
  allDocuments,
  optionalDocuments,
  assignments,
  acks,
  minorConsent,
  externalDocUrlByPath,
}: {
  clientId: string;
  allDocuments: LegalDocument[];
  optionalDocuments: LegalDocument[];
  assignments: ClientDocumentAssignment[];
  acks: ClientDocumentAcknowledgment[];
  minorConsent: ClientMinorConsent | null;
  externalDocUrlByPath: Map<string, string>;
}) {
  const assignedDocIds = new Set(assignments.map((a) => a.document_id));
  const ackByDocumentAndVersion = new Map<string, ClientDocumentAcknowledgment>();
  for (const a of acks) {
    ackByDocumentAndVersion.set(`${a.document_id}:${a.document_version}`, a);
  }

  const minorConsentDoc = allDocuments.find((d) => d.key === "minor_consent");
  const minorConsentAssigned = minorConsentDoc
    ? assignedDocIds.has(minorConsentDoc.id)
    : false;
  const visibleDocuments = allDocuments.filter(
    (d) => d.key !== "minor_consent" && (d.assigned_to_all || assignedDocIds.has(d.id))
  );

  return (
    <div className="space-y-4">
      {minorConsentAssigned ? (
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="font-medium text-ink">Minor Consent &amp; Intake Addendum</p>
            {minorConsent?.signed_at ? (
              <Badge tone="green">signed {minorConsent.signed_at.slice(0, 10)}</Badge>
            ) : (
              <Badge tone="gold">not filled out yet</Badge>
            )}
          </div>
          {minorConsent?.signed_at ? (
            <p className="text-xs text-gray">
              Signed by {minorConsent.guardian_signature_name} on{" "}
              {minorConsent.signed_at.slice(0, 10)}
            </p>
          ) : null}
        </Card>
      ) : null}

      {visibleDocuments.length === 0 ? (
        <EmptyState
          title="No documents yet"
          body="Documents assigned to this client — and whether they've read or signed them — will show up here."
        />
      ) : (
        visibleDocuments.map((doc) => {
          const ack = ackByDocumentAndVersion.get(`${doc.id}:${doc.version}`);
          const externalUrl = ack?.external_file_path
            ? externalDocUrlByPath.get(ack.external_file_path)
            : null;
          const boundRecordExternal = recordExternalDocumentSignature.bind(
            null,
            clientId,
            doc.id
          );
          return (
            <Card key={doc.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-medium text-ink">{doc.title}</p>
                {ack ? (
                  <Badge tone="green">
                    {ack.signed_via === "external"
                      ? `signed outside the app ${ack.acknowledged_at.slice(0, 10)}`
                      : ack.signed_name
                        ? `signed ${ack.acknowledged_at.slice(0, 10)}`
                        : `read ${ack.acknowledged_at.slice(0, 10)}`}
                  </Badge>
                ) : (
                  <Badge tone="gold">not reviewed yet</Badge>
                )}
              </div>
              <DocumentBody text={doc.body} />
              {ack?.signed_name ? (
                <p className="text-xs text-gray">
                  Signed by {ack.signed_name} on {ack.acknowledged_at.slice(0, 10)}
                  {externalUrl ? (
                    <>
                      {" — "}
                      <a
                        href={externalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-rose hover:underline"
                      >
                        view uploaded copy
                      </a>
                    </>
                  ) : null}
                </p>
              ) : null}
              {!ack || ack.signed_via === "external" ? (
                <Collapsible
                  label={
                    ack
                      ? "Replace the uploaded copy"
                      : "Already signed outside the app?"
                  }
                >
                  <form action={boundRecordExternal} className="space-y-2">
                    <p className="text-xs text-gray">
                      For a client who filled this out on paper (or before
                      this feature existed) — upload the signed copy instead
                      of making them redo it in the app.
                    </p>
                    <Input
                      name="signed_name"
                      placeholder="Name as signed on the form"
                      required
                      defaultValue={ack?.signed_name ?? ""}
                    />
                    <input
                      type="file"
                      name="file"
                      accept="image/*,.pdf"
                      required
                      className="block w-full text-xs text-gray file:mr-3 file:rounded-lg file:border-0 file:bg-rose/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-rose"
                    />
                    <Button type="submit" variant="secondary">
                      Save signed copy
                    </Button>
                  </form>
                </Collapsible>
              ) : null}
            </Card>
          );
        })
      )}

      {optionalDocuments.length > 0 ? (
        <div>
          <p className="mb-2 text-sm font-medium text-gray">
            Assign additional documents
          </p>
          <Card className="space-y-4">
            <p className="text-sm text-gray">
              These only go to clients checked below — not everyone.
            </p>
            {optionalDocuments.map((doc) => {
              const isAssigned = assignedDocIds.has(doc.id);
              return (
                <div
                  key={doc.id}
                  className="space-y-2 border-t border-grayLt pt-3 first:border-0 first:pt-0"
                >
                  <form
                    action={async (formData: FormData) => {
                      "use server";
                      await setClientDocumentAssignment(
                        clientId,
                        doc.id,
                        formData.get("assigned") === "on"
                      );
                    }}
                    className="flex items-center justify-between gap-3"
                  >
                    <Checkbox
                      name="assigned"
                      label={doc.title}
                      defaultChecked={isAssigned}
                    />
                    <Button type="submit" variant="secondary">
                      Save
                    </Button>
                  </form>
                </div>
              );
            })}
          </Card>
        </div>
      ) : null}
    </div>
  );
}

function ClientIntakeSummary({ intake }: { intake: ClientIntake }) {
  const balanceFlags = [
    intake.fall_past_year && "fall in the past year",
    intake.near_fall && "near-fall/stumble",
    intake.fear_of_falling && "fear of falling",
  ].filter(Boolean);
  const boneFlags = [
    intake.osteoporosis && "osteoporosis/osteopenia",
    intake.joint_replacement && "joint replacement",
    intake.arthritis && "arthritis",
    intake.hypermobility && "hypermobility",
    intake.pots_dysautonomia && "POTS/dysautonomia",
    intake.mcas && "MCAS",
    intake.autoimmune_condition && "autoimmune condition",
  ].filter(Boolean);
  const dayFlags = [
    intake.lives_alone && "lives alone",
    intake.drives_self && "drives self",
    intake.stairs_daily && "stairs daily",
  ].filter(Boolean);
  const healthHistoryFlags = [
    intake.heart_condition && "heart condition",
    intake.high_blood_pressure && "high blood pressure",
    intake.diabetes && "diabetes",
    intake.thyroid_condition && "thyroid condition",
    intake.joint_issues && "joint issues",
    intake.asthma && "asthma",
    intake.anxiety_depression && "anxiety/depression",
    intake.eating_disorder_history && "eating disorder history",
    intake.pregnancy_postpartum && "pregnancy/postpartum",
  ].filter(Boolean);

  return (
    <Card className="space-y-3 text-sm">
      {intake.why_here ? (
        <Field label="Why they're here" value={intake.why_here} />
      ) : null}
      {intake.why_worthwhile ? (
        <Field
          label="What would make it worthwhile"
          value={intake.why_worthwhile}
        />
      ) : null}
      {balanceFlags.length > 0 ? (
        <Field label="Balance & falls" value={balanceFlags.join(", ")} />
      ) : null}
      {intake.balance_notes ? (
        <Field label="Balance notes" value={intake.balance_notes} />
      ) : null}
      {boneFlags.length > 0 ? (
        <Field
          label="Bones, joints & chronic conditions"
          value={boneFlags.join(", ")}
        />
      ) : null}
      {intake.bones_notes ? (
        <Field label="Bones notes" value={intake.bones_notes} />
      ) : null}
      {intake.fitness_level ? (
        <Field
          label="Fitness level"
          value={intake.fitness_level.replaceAll("_", " ")}
        />
      ) : null}
      {intake.body_satisfaction_scale != null ? (
        <Field
          label="Body satisfaction"
          value={`${intake.body_satisfaction_scale}/10`}
        />
      ) : null}
      {intake.strong_areas ? (
        <Field label="Strong areas" value={intake.strong_areas} />
      ) : null}
      {intake.injuries_limitations ? (
        <Field
          label="Injuries / limitations"
          value={intake.injuries_limitations}
        />
      ) : null}
      {healthHistoryFlags.length > 0 ? (
        <Field
          label="General health history"
          value={healthHistoryFlags.join(", ")}
        />
      ) : null}
      {intake.medications ? (
        <Field label="Medications" value={intake.medications} />
      ) : null}
      {intake.doctor_name ? (
        <Field label="Doctor" value={intake.doctor_name} />
      ) : null}
      {intake.medical_clearance ? (
        <Field
          label="Medical clearance"
          value={intake.medical_clearance.replaceAll("_", " ")}
        />
      ) : null}
      {dayFlags.length > 0 ? (
        <Field label="Day to day" value={dayFlags.join(", ")} />
      ) : null}
      {intake.day_to_day_notes ? (
        <Field label="Day to day notes" value={intake.day_to_day_notes} />
      ) : null}
      {intake.pain_location ? (
        <Field label="Pain location" value={intake.pain_location} />
      ) : null}
      {intake.pain_duration ? (
        <Field label="Pain duration" value={intake.pain_duration} />
      ) : null}
      {intake.pain_better ? (
        <Field label="What helps" value={intake.pain_better} />
      ) : null}
      {intake.pain_worse ? (
        <Field label="What worsens it" value={intake.pain_worse} />
      ) : null}
      {intake.pain_type && intake.pain_type.length > 0 ? (
        <Field label="Pain type" value={intake.pain_type.join(", ")} />
      ) : null}
      <Field
        label="Energy / Sleep / Stress / Confidence"
        value={`${intake.energy_scale ?? "—"} / ${intake.sleep_scale ?? "—"} / ${intake.stress_scale ?? "—"} / ${intake.confidence_scale ?? "—"}`}
      />
      {intake.goal_change_description ? (
        <Field
          label="What they want to change"
          value={intake.goal_change_description}
        />
      ) : null}
      {intake.goal_success_3_months ? (
        <Field
          label="Success in 3 months"
          value={intake.goal_success_3_months}
        />
      ) : null}
      {intake.goal_held_back_before ? (
        <Field
          label="What's held them back before"
          value={intake.goal_held_back_before}
        />
      ) : null}
      {intake.goal_importance_scale != null ||
      intake.confidence_to_change_scale != null ? (
        <Field
          label="Goal importance / Confidence to change"
          value={`${intake.goal_importance_scale ?? "—"} / ${intake.confidence_to_change_scale ?? "—"}`}
        />
      ) : null}
      {intake.nutrition_relationship ? (
        <Field
          label="Nutrition relationship"
          value={intake.nutrition_relationship.replaceAll("_", " ")}
        />
      ) : null}
      {intake.nutrition_notes ? (
        <Field label="Nutrition notes" value={intake.nutrition_notes} />
      ) : null}
      {intake.foods_loved ? (
        <Field label="Foods they love" value={intake.foods_loved} />
      ) : null}
      {intake.foods_scary ? (
        <Field label="Foods that feel scary" value={intake.foods_scary} />
      ) : null}
      {intake.diet_history ? (
        <Field
          label="Diet history"
          value={intake.diet_history.replaceAll("_", " ")}
        />
      ) : null}
      {intake.food_stress_scale != null ? (
        <Field
          label="Food stress impact"
          value={`${intake.food_stress_scale}/10`}
        />
      ) : null}
      {intake.support_system ? (
        <Field label="Support system" value={intake.support_system} />
      ) : null}
      {intake.competing_demands ? (
        <Field
          label="Competing demands"
          value={intake.competing_demands}
        />
      ) : null}
      {intake.average_sleep_hours || intake.sleep_duration_pattern ? (
        <Field
          label="Sleep"
          value={`${intake.average_sleep_hours ?? "—"} per night, for ${intake.sleep_duration_pattern ?? "—"}`}
        />
      ) : null}
      {intake.stress_sources ? (
        <Field label="Stress sources" value={intake.stress_sources} />
      ) : null}
      {intake.stress_coping ? (
        <Field label="How they cope" value={intake.stress_coping} />
      ) : null}
      {intake.coaching_style ? (
        <Field
          label="Coaching style preference"
          value={intake.coaching_style.replaceAll("_", " ")}
        />
      ) : null}
      {intake.feedback_style ? (
        <Field
          label="Feedback style preference"
          value={intake.feedback_style.replaceAll("_", " ")}
        />
      ) : null}
      {intake.contact_method ? (
        <Field
          label="Preferred contact method"
          value={intake.contact_method.replaceAll("_", " ")}
        />
      ) : null}
      {intake.checkin_frequency ? (
        <Field
          label="Check-in frequency"
          value={intake.checkin_frequency.replaceAll("_", " ")}
        />
      ) : null}
      {intake.accountability_style ? (
        <Field
          label="Accountability style"
          value={intake.accountability_style.replaceAll("_", " ")}
        />
      ) : null}
      {intake.past_coach_what_didnt_work ? (
        <Field
          label="What hasn't worked before"
          value={intake.past_coach_what_didnt_work}
        />
      ) : null}
      {intake.anything_else ? (
        <Field label="Anything else" value={intake.anything_else} />
      ) : null}
      {intake.referral_source ? (
        <Field
          label="How they heard about us"
          value={intake.referral_source.replaceAll("_", " ")}
        />
      ) : null}
    </Card>
  );
}

interface CustomDayRowShape {
  id: string;
  program_day_id: string | null;
  extra_day_id: string | null;
  position: number;
  exercise_name: string;
  exercise_id: string | null;
  sets: string | null;
  reps: string | null;
  notes: string | null;
}

function ProgramTab({
  clientId,
  clientName,
  trackName,
  currentPhase,
  programDays,
  overrides,
  exerciseLibrary,
  customRowsByDayId,
  hiddenDayIds,
  extraDays,
  extraCustomRowsByExtraDayId,
  recentLoggedWorkouts,
  recentSessions,
  sessionMode,
  programLastUpdatedAt,
}: {
  clientId: string;
  clientName: string;
  trackName: string | null;
  currentPhase: ClientPhaseHistory | null;
  programDays: ProgramDayWithExercisesRow[];
  overrides: ClientProgramOverride[];
  exerciseLibrary: ExerciseLibraryEntry[];
  customRowsByDayId: Map<string, CustomDayRowShape[]>;
  hiddenDayIds: Set<string>;
  extraDays: { id: string; day_number: number; day_label: string }[];
  extraCustomRowsByExtraDayId: Map<string, CustomDayRowShape[]>;
  recentLoggedWorkouts: {
    source: "session" | "activity";
    id: string;
    date: string;
    label: string;
    entries: SessionEntry[];
  }[];
  recentSessions: TrainingSession[];
  sessionMode: Client["session_mode"];
  programLastUpdatedAt: string | null;
}) {
  const overrideByPdeId = new Map(overrides.map((o) => [o.program_day_exercise_id, o]));

  const sevenDaysAgo = toDateString(
    new Date(nowInBusinessTz().getTime() - 6 * 24 * 60 * 60 * 1000)
  );
  const completedDayLabels = new Set(
    recentSessions.filter((s) => s.date >= sevenDaysAgo).map((s) => s.day_label)
  );

  if (!currentPhase) {
    return (
      <EmptyState
        title="No active phase"
        body="This client isn't on a care profile with phase tracking yet, so there's no program to show here."
      />
    );
  }

  if (programDays.length === 0 && extraDays.length === 0) {
    return (
      <EmptyState
        title="No program days set up"
        body={`No program has been built for ${phaseInfo(currentPhase.phase).name} on this client's track yet. Build it from Programs in the main nav -- that shared template applies to everyone on this care profile.`}
      />
    );
  }

  return (
    <div className="space-y-4">
      {sessionMode === "virtual" ? (
        <Card className="space-y-2">
          <p className="font-medium text-ink">Async programming</p>
          <p className="text-sm text-gray">
            {programLastUpdatedAt
              ? `Last marked updated ${programLastUpdatedAt.slice(0, 10)}.`
              : "Never marked updated yet."}{" "}
            This client has no standing sessions — after you make their
            program changes for the week/cycle below, mark it updated so
            their dashboard reflects it.
          </p>
          <form
            action={async () => {
              "use server";
              await touchProgramUpdated(clientId);
            }}
          >
            <Button type="submit" variant="secondary">
              Mark program updated today
            </Button>
          </form>
        </Card>
      ) : null}
      <p className="text-sm text-gray">
        {phaseInfo(currentPhase.phase).name} — this client&apos;s program.
        Drag by the handle to reorder, or swap/change sets-reps/remove a
        movement — all of it only affects this client; the shared template
        everyone else on their track follows is unchanged.
      </p>
      {programDays.map((day) => {
        const dayLabel = `Day ${day.day_number}: ${day.day_label}`;
        const isHidden = hiddenDayIds.has(day.id);

        if (isHidden) {
          return (
            <Card key={day.id} className="flex items-center justify-between border-grayLt/60 bg-cream/40">
              <p className="text-sm text-gray">
                {dayLabel} — <span className="italic">hidden for {clientName}</span>
              </p>
              <form
                action={async () => {
                  "use server";
                  await unhideProgramDayForClient(clientId, day.id);
                }}
              >
                <button type="submit" className="text-xs text-rose hover:underline">
                  Restore this day
                </button>
              </form>
            </Card>
          );
        }

        const ordered = day.program_day_exercises
          .slice()
          .sort(
            (a, b) =>
              (overrideByPdeId.get(a.id)?.position_override ?? a.position) -
              (overrideByPdeId.get(b.id)?.position_override ?? b.position)
          )
          .map((pde) => {
            const override = overrideByPdeId.get(pde.id);
            return {
              pdeId: pde.id,
              name: pde.exercises?.name ?? "(deleted exercise)",
              sets: pde.sets,
              reps: formatReps(pde.reps, pde.exercises?.laterality),
              tempo: pde.tempo,
              substituteExerciseId: override?.substitute_exercise_id ?? null,
              setsOverride: override?.sets_override ?? null,
              repsOverride: override?.reps_override ?? null,
              tempoOverride: override?.tempo_override ?? null,
              removed: override?.removed ?? false,
            };
          });

        const isCompleted = completedDayLabels.has(dayLabel);
        const customRows = customRowsByDayId.get(day.id) ?? [];
        return (
          <Card key={day.id}>
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-ink">
                {dayLabel}
                {isCompleted ? (
                  <span className="text-teal" aria-label="Completed">
                    {" "}
                    ✓
                  </span>
                ) : null}
              </p>
              <form
                action={async () => {
                  "use server";
                  await hideProgramDayForClient(clientId, day.id);
                }}
              >
                <button type="submit" className="text-xs text-gray hover:text-pink">
                  Hide this day for {clientName}
                </button>
              </form>
            </div>
            <SetDayFromWorkoutForm
              clientId={clientId}
              target={{ programDayId: day.id }}
              recentLoggedWorkouts={recentLoggedWorkouts}
            />
            <div className="mt-3">
              {customRows.length > 0 ? (
                <CustomProgramDayEditor
                  key={customRows.map((r) => r.id).join(",")}
                  clientId={clientId}
                  target={{ programDayId: day.id }}
                  trackName={trackName}
                  initialRows={customRows.map((r) => ({
                    exercise: r.exercise_name,
                    exerciseId: r.exercise_id ?? "",
                    sets: r.sets ?? "",
                    reps: r.reps ?? "",
                    notes: r.notes ?? "",
                  }))}
                  exerciseLibrary={exerciseLibrary}
                />
              ) : (
                <>
                  <ProgramDayEditor
                    clientId={clientId}
                    exercises={ordered}
                    exerciseLibrary={exerciseLibrary}
                  />
                  <form
                    action={promoteDayToCustom.bind(null, clientId, day.id)}
                    className="mt-2"
                  >
                    <button
                      type="submit"
                      className="text-xs text-gray hover:text-ink"
                    >
                      Need to add or remove exercises for {clientName}?
                      Customize this day →
                    </button>
                  </form>
                </>
              )}
            </div>
          </Card>
        );
      })}

      {extraDays.map((day) => {
        const dayLabel = `Day ${day.day_number}: ${day.day_label}`;
        const isCompleted = completedDayLabels.has(dayLabel);
        const customRows = extraCustomRowsByExtraDayId.get(day.id) ?? [];
        return (
          <Card key={day.id} className="border-teal/40 bg-teal/5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-ink">
                {dayLabel}
                {isCompleted ? (
                  <span className="text-teal" aria-label="Completed">
                    {" "}
                    ✓
                  </span>
                ) : null}
                <span className="ml-2 text-xs font-normal text-gray">
                  only on {clientName}&apos;s program
                </span>
              </p>
              <form
                action={async () => {
                  "use server";
                  await removeExtraProgramDay(clientId, day.id);
                }}
              >
                <button type="submit" className="text-xs text-gray hover:text-pink">
                  Remove this day
                </button>
              </form>
            </div>
            <SetDayFromWorkoutForm
              clientId={clientId}
              target={{ extraDayId: day.id }}
              recentLoggedWorkouts={recentLoggedWorkouts}
            />
            <div className="mt-3">
              <CustomProgramDayEditor
                key={customRows.map((r) => r.id).join(",")}
                clientId={clientId}
                target={{ extraDayId: day.id }}
                trackName={trackName}
                initialRows={customRows.map((r) => ({
                  exercise: r.exercise_name,
                  exerciseId: r.exercise_id ?? "",
                  sets: r.sets ?? "",
                  reps: r.reps ?? "",
                  notes: r.notes ?? "",
                }))}
                exerciseLibrary={exerciseLibrary}
              />
            </div>
          </Card>
        );
      })}

      <Card className="space-y-2">
        <p className="text-sm font-medium text-ink">
          Add a day for {clientName}
        </p>
        <p className="text-xs text-gray">
          Only shows up on their program -- nobody else on this track gets it.
        </p>
        <AddDayForm clientId={clientId} phase={currentPhase.phase} />
      </Card>
    </div>
  );
}

async function LogTab({
  clientId,
  sessions,
  activities,
  supabase,
  habits,
  habitLogs,
  nutritionLogs,
  recipes,
  foodCautions,
  symptomLogs,
  symptomTrackerEnabled,
  replyByItemKey,
  exerciseLibrary,
  currentPhase,
}: {
  clientId: string;
  sessions: TrainingSession[];
  activities: Activity[];
  supabase: Awaited<ReturnType<typeof createClient>>;
  habits: ClientHabit[];
  habitLogs: ClientHabitLog[];
  nutritionLogs: ClientNutritionLog[];
  recipes: ClientRecipe[];
  foodCautions: string[];
  symptomLogs: SharedSymptomDayLog[];
  symptomTrackerEnabled: boolean;
  replyByItemKey: Map<string, CoachItemReply>;
  exerciseLibrary: ExerciseLibraryEntry[];
  currentPhase: ClientPhaseHistory | null;
}) {
  const mediaPaths = [
    ...new Set([
      ...sessions.flatMap((s) => s.entries.map((e) => e.media_path).filter(Boolean)),
      ...activities.map((a) => a.photo_path).filter(Boolean),
    ]),
  ] as string[];

  const mediaUrlByPath = new Map<string, string>();
  if (mediaPaths.length > 0) {
    await Promise.all(
      mediaPaths.map(async (path) => {
        const { data } = await supabase.storage
          .from("form-checks")
          .createSignedUrl(path, 3600);
        if (data?.signedUrl) mediaUrlByPath.set(path, data.signedUrl);
      })
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const entries = mergeLogEntries(sessions, activities);

  // An entry logged against a matched exercise from the library (picked
  // from the autocomplete while logging, program day or freestyle alike)
  // carries exercise_id -- resolve those here so she sees the same
  // cues/description/demo looking back at a past session.
  const loggedExerciseIds = [
    ...new Set(
      (sessions ?? []).flatMap((s) =>
        s.entries.map((e) => e.exercise_id).filter((v): v is string => !!v)
      )
    ),
  ];
  const { data: loggedExercises } = loggedExerciseIds.length
    ? await supabase
        .from("exercises")
        .select("id, name, client_description, coach_cues, video_url")
        .in("id", loggedExerciseIds)
    : {
        data: [] as {
          id: string;
          name: string;
          client_description: string | null;
          coach_cues: string | null;
          video_url: string | null;
        }[],
      };
  const loggedExerciseById = new Map((loggedExercises ?? []).map((e) => [e.id, e]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Link
          href={`/coach/clients/${clientId}/log-session`}
          className="inline-block rounded-xl bg-rose px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          + Log session
        </Link>
      </div>

      <Card>
        <Collapsible label="+ Log activity for this client">
          <AddActivityForm clientId={clientId} today={today} exerciseLibrary={exerciseLibrary} />
        </Collapsible>
      </Card>

      <div className="flex flex-wrap gap-3 text-xs text-gray">
        {(["coached", "solo", "activity"] as const).map((kind) => (
          <span key={kind} className="flex items-center gap-1">
            <Badge tone={LOG_ENTRY_KIND_TONE[kind]}>{LOG_ENTRY_KIND_LABEL[kind]}</Badge>
          </span>
        ))}
      </div>

      {entries.length === 0 ? (
        <EmptyState
          title="Nothing logged yet"
          body="Log a session, or log an activity above, to start building this client's history."
        />
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => {
            const s = entry.session;
            const a = entry.activity;
            return (
              <Card key={`${entry.kind === "activity" ? "a" : "s"}-${entry.id}`}>
                <div className="flex items-center justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-ink">
                      {s ? s.day_label : a!.type}
                    </p>
                    <Badge tone={LOG_ENTRY_KIND_TONE[entry.kind]}>
                      {LOG_ENTRY_KIND_LABEL[entry.kind]}
                    </Badge>
                    {s?.session_type && s.session_type !== "freestyle" ? (
                      <Badge tone="gray">{SESSION_TYPE_LABEL[s.session_type]}</Badge>
                    ) : null}
                    {entry.loggedBy === "client" ? (
                      <Badge tone="gray">logged by client</Badge>
                    ) : null}
                    {s?.payment_status === "paid" ? (
                      <Badge tone="teal">paid</Badge>
                    ) : s?.payment_status === "unpaid" ? (
                      <Badge tone="pink">not paid</Badge>
                    ) : s?.payment_status === "waived" ? (
                      <Badge tone="gray">waived</Badge>
                    ) : null}
                  </div>
                  <p className="text-sm text-gray">{entry.date}</p>
                </div>

                {s && s.entries.length > 0 ? (
                  <ul className="mt-2 space-y-1 text-sm text-gray">
                    {s.entries.map((e, i) => {
                      const matched = e.exercise_id ? loggedExerciseById.get(e.exercise_id) : null;
                      return (
                        <li key={i}>
                          {e.exercise}
                          {e.sets || e.reps ? ` — ${e.sets}x${e.reps}` : ""}
                          {e.weight ? ` @ ${e.weight}` : ""}
                          {e.substitute_exercise_id ? (
                            <span className="text-xs text-rose">
                              {" "}
                              (client swapped from {e.prescribed_exercise || "prescribed movement"})
                            </span>
                          ) : null}
                          {e.notes ? (
                            <span className="block text-xs text-gray/80">
                              {e.notes}
                            </span>
                          ) : null}
                          {e.media_path && mediaUrlByPath.has(e.media_path) ? (
                            <a
                              href={mediaUrlByPath.get(e.media_path)}
                              target="_blank"
                              rel="noreferrer"
                              className="block text-xs text-rose hover:underline"
                            >
                              View photo/video →
                            </a>
                          ) : null}
                          {matched?.client_description || matched?.coach_cues ? (
                            <Collapsible label="Library notes">
                              {matched.client_description ? (
                                <p className="whitespace-pre-wrap text-sm text-gray">
                                  {matched.client_description}
                                </p>
                              ) : null}
                              {matched.coach_cues ? (
                                <p className="mt-1 whitespace-pre-wrap text-sm text-gray">
                                  <span className="font-medium text-ink">Cues: </span>
                                  {matched.coach_cues}
                                </p>
                              ) : null}
                            </Collapsible>
                          ) : null}
                          {matched?.video_url ? (
                            <a
                              href={matched.video_url}
                              target="_blank"
                              rel="noreferrer"
                              className="block text-xs font-medium text-rose hover:underline"
                            >
                              ▶ Watch demo
                            </a>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {s?.rating ? (
                  <p className="mt-2 text-sm text-gray">Rating: {s.rating}/5</p>
                ) : null}
                {s?.day_notes ? (
                  <p className="mt-1 text-sm text-ink">{s.day_notes}</p>
                ) : null}
                {s?.nutrition_details ? (
                  <dl className="mt-2 space-y-1.5 rounded-lg bg-cream/50 p-2.5 text-sm">
                    {NUTRITION_SESSION_FIELDS.filter(
                      (f) => s.nutrition_details![f.key]
                    ).map((f) => (
                      <div key={f.key}>
                        <dt className="text-xs font-medium uppercase tracking-wide text-gray/70">
                          {f.label}
                        </dt>
                        <dd className="text-ink">{s.nutrition_details![f.key]}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
                {s?.body_map && s.body_map.length > 0 ? (
                  <Collapsible label="View body map" className="mt-2">
                    <BodyMapInput defaultValue={s.body_map} readOnly />
                  </Collapsible>
                ) : null}

                {a ? (
                  <>
                    {a.duration ? (
                      <p className="mt-2 text-sm text-gray">{a.duration}</p>
                    ) : null}
                    {a.photo_path && mediaUrlByPath.has(a.photo_path) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={mediaUrlByPath.get(a.photo_path)}
                        alt="Activity photo"
                        className="mt-2 max-h-64 w-full rounded-xl object-cover"
                      />
                    ) : null}
                    {a.notes ? (
                      <p className="mt-1 text-sm text-ink">{a.notes}</p>
                    ) : null}
                  </>
                ) : null}

                {a && a.entries.length > 0 && currentPhase ? (
                  <Collapsible label="Add to program" className="mt-2">
                    <ul className="mb-2 space-y-0.5 text-sm text-gray">
                      {a.entries.map((e, i) => (
                        <li key={i}>
                          {e.exercise}
                          {e.sets || e.reps ? ` — ${e.sets}x${e.reps}` : ""}
                        </li>
                      ))}
                    </ul>
                    <AddActivityToProgramButton
                      clientId={clientId}
                      phase={currentPhase.phase}
                      activityId={a.id}
                    />
                    <p className="mt-1 text-xs text-gray">
                      Adds a day with these exercises to this client&apos;s
                      program -- only for them, not the shared track
                      template. To set an existing day from this instead,
                      use the picker on that day in the Program tab.
                    </p>
                  </Collapsible>
                ) : null}

                <Collapsible
                  label={
                    (s?.coach_notes ?? a?.coach_notes)
                      ? "Coach notes (only you see this)"
                      : "+ Add a coach note (only you see this)"
                  }
                  className="mt-2"
                >
                  <form
                    action={async (formData: FormData) => {
                      "use server";
                      await setLogEntryCoachNotes(
                        clientId,
                        s ? "session" : "activity",
                        entry.id,
                        formData
                      );
                    }}
                    className="mt-2 space-y-2"
                  >
                    <Textarea
                      name="coach_notes"
                      rows={2}
                      placeholder="What should shape the next session -- what to repeat, what to address..."
                      defaultValue={s?.coach_notes ?? a?.coach_notes ?? ""}
                    />
                    <Button type="submit" variant="secondary">
                      Save note
                    </Button>
                  </form>
                </Collapsible>

                {a ? (
                  <ItemReplyEditor
                    clientId={clientId}
                    itemType="activity"
                    itemId={entry.id}
                    initialEmoji={replyByItemKey.get(`activity:${entry.id}`)?.emoji ?? null}
                    initialNote={replyByItemKey.get(`activity:${entry.id}`)?.note ?? null}
                  />
                ) : null}

                {s ? (
                  <div className="mt-2 flex items-center gap-3">
                    {entry.loggedBy !== "client" ? (
                      <Link
                        href={`/coach/clients/${clientId}/log-session/${s.id}/edit`}
                        className="text-xs font-medium text-rose hover:underline"
                      >
                        Edit
                      </Link>
                    ) : null}
                    <form
                      action={async () => {
                        "use server";
                        await deleteLoggedSession(clientId, s.id);
                      }}
                    >
                      <ConfirmButton
                        variant="ghost"
                        confirmText="Delete this logged session? This can't be undone -- if it was really out-of-session activity, log it as one from the form above instead."
                        className="text-xs text-gray hover:text-pink"
                      >
                        Delete
                      </ConfirmButton>
                    </form>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <Collapsible label="Habits (client-tracked)">
          <HabitsTab habits={habits} habitLogs={habitLogs} clientId={clientId} />
        </Collapsible>
      </Card>

      <Card>
        <Collapsible label="Meal suggestions">
          <MealSuggestionsSection
            clientId={clientId}
            supabase={supabase}
            cautions={foodCautions}
          />
        </Collapsible>
      </Card>

      <Card>
        <Collapsible label="Nutrition (client-tracked)">
          <NutritionTab
            nutritionLogs={nutritionLogs}
            recipes={recipes}
            supabase={supabase}
            clientId={clientId}
            replyByItemKey={replyByItemKey}
          />
        </Collapsible>
      </Card>

      {symptomTrackerEnabled ? (
        <Card>
          <Collapsible label="Symptoms (shared with you)">
            <SymptomsTab symptomLogs={symptomLogs} />
          </Collapsible>
        </Card>
      ) : null}
    </div>
  );
}

const ATTENDANCE_PAST_LOOKBACK_DAYS = 14;
const ATTENDANCE_APP_LAUNCH_DATE = "2026-08-24";

function AttendanceTab({
  clientId,
  schedules,
  occurrences,
  sessions,
  paymentSchedule,
}: {
  clientId: string;
  schedules: ClientSchedule[];
  occurrences: SessionOccurrence[];
  sessions: { date: string }[];
  paymentSchedule: Client["payment_schedule"];
}) {
  const resolvedDates = new Set(occurrences.map((o) => o.occurrence_date));
  const upcoming = upcomingOccurrences(schedules, resolvedDates, 14);

  // Recurring slots in the recent past with no occurrence recorded at all
  // and no logged session -- e.g. a client late-cancelled by text and paid
  // the fee in person, but it never got marked here at the time. Same
  // lookback window the Motherboard's "Payments not logged" uses.
  const todayStr = toDateString(nowInBusinessTz());
  const loggedDateSet = new Set(sessions.map((s) => s.date));
  const pastUnresolved: typeof upcoming = [];
  for (const s of schedules) {
    if (!s.active) continue;
    for (let i = 1; i <= ATTENDANCE_PAST_LOOKBACK_DAYS; i++) {
      const d = new Date(`${todayStr}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() - i);
      const dateStr = toDateString(d);
      if (dateStr < ATTENDANCE_APP_LAUNCH_DATE) break;
      if (!scheduleOccursOn(s, dateStr)) continue;
      if (resolvedDates.has(dateStr) || loggedDateSet.has(dateStr)) continue;
      pastUnresolved.push({
        date: dateStr,
        dayOfWeek: s.day_of_week,
        timeOfDay: s.time_of_day,
        label: s.label,
        scheduleId: s.id,
        cadence: s.cadence,
      });
    }
  }
  pastUnresolved.sort((a, b) => b.date.localeCompare(a.date));
  const feeAmount = lateCancellationFeeAmount(paymentSchedule);

  function OutcomeCard(occ: (typeof upcoming)[number]) {
    const late = isLateCancellation(occ.date, occ.timeOfDay);
    return (
      <Card key={`${occ.scheduleId}-${occ.date}`}>
        <p className="font-medium text-ink">
          {occ.date} · {formatSchedule(occ.dayOfWeek, occ.timeOfDay, occ.cadence)}
          {occ.label ? ` · ${occ.label}` : ""}
        </p>
        <form
          action={async (formData: FormData) => {
            "use server";
            formData.set("occurrence_date", occ.date);
            formData.set("client_schedule_id", occ.scheduleId);
            await logSessionOccurrence(clientId, formData);
          }}
          className="mt-2 space-y-2"
        >
          <div className="flex flex-wrap items-end gap-2">
            <Select name="status" defaultValue="" className="w-40" required>
              <option value="" disabled>
                Mark as…
              </option>
              <option value="cancelled">Cancelled</option>
              <option value="late_cancelled">Late cancel (&lt;12h)</option>
              <option value="rescheduled">Rescheduled</option>
              <option value="completed">Completed</option>
            </Select>
            <Button type="submit" variant="secondary">
              Save
            </Button>
          </div>
          <Textarea
            name="notes"
            rows={1}
            placeholder="Reason, or reschedule details (optional)"
          />
          <div className="rounded-xl border border-grayLt bg-cream/50 p-2.5">
            <Checkbox
              name="fee_charged"
              label="A late cancellation fee was already collected for this"
            />
            <div className="mt-2 flex items-end gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Amount
                </label>
                <Input
                  name="fee_amount"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={feeAmount}
                  className="w-24"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Paid on
                </label>
                <Input name="fee_paid_on" type="date" defaultValue={occ.date} />
              </div>
            </div>
          </div>
        </form>
        <div className="mt-2 flex flex-wrap gap-2">
          <form
            action={async () => {
              "use server";
              await coachCancelSession(
                clientId,
                occ.date,
                occ.scheduleId,
                false,
                occ.timeOfDay
              );
            }}
          >
            <ConfirmButton
              variant="danger"
              confirmText={`Cancel this session on ${occ.date} and email them?`}
            >
              I&apos;m unavailable — cancel &amp; email them
            </ConfirmButton>
          </form>
          {late ? (
            <>
              <form
                action={async () => {
                  "use server";
                  await coachCancelSessionAsClient(
                    clientId,
                    occ.date,
                    occ.scheduleId,
                    occ.timeOfDay,
                    false
                  );
                }}
              >
                <ConfirmButton
                  variant="secondary"
                  confirmText={`This is inside the 12-hour window — charge the $${feeAmount} late cancellation fee for ${occ.date}?`}
                >
                  Client unavailable — charge ${feeAmount}
                </ConfirmButton>
              </form>
              <form
                action={async () => {
                  "use server";
                  await coachCancelSessionAsClient(
                    clientId,
                    occ.date,
                    occ.scheduleId,
                    occ.timeOfDay,
                    true
                  );
                }}
              >
                <ConfirmButton
                  variant="secondary"
                  confirmText={`This is inside the 12-hour window — waive the late cancellation fee for ${occ.date}?`}
                >
                  Client unavailable — waive fee
                </ConfirmButton>
              </form>
            </>
          ) : (
            <form
              action={async () => {
                "use server";
                await coachCancelSessionAsClient(
                  clientId,
                  occ.date,
                  occ.scheduleId,
                  occ.timeOfDay,
                  true
                );
              }}
            >
              <ConfirmButton
                variant="secondary"
                confirmText={`Cancel this session on ${occ.date} — client unavailable, no charge?`}
              >
                Client unavailable
              </ConfirmButton>
            </form>
          )}
        </div>
      </Card>
    );
  }

  const counts = occurrences.reduce(
    (acc, o) => {
      acc[o.status] = (acc[o.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<OccurrenceStatus, number>
  );
  const total = occurrences.length;
  const cancelledOrLate = (counts.cancelled ?? 0) + (counts.late_cancelled ?? 0);
  const cancellationRatePct =
    total > 0 ? Math.round((cancelledOrLate / total) * 100) : null;

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-sm font-medium text-gray">
          Cancellation rate (all recorded)
        </p>
        {cancellationRatePct !== null ? (
          <p className="mt-1 text-2xl font-semibold text-ink">
            {cancellationRatePct}%
            <span className="text-base font-normal text-gray">
              {" "}
              — {counts.completed ?? 0} completed · {counts.cancelled ?? 0}{" "}
              cancelled · {counts.late_cancelled ?? 0} late cancel ·{" "}
              {counts.rescheduled ?? 0} rescheduled
            </span>
          </p>
        ) : (
          <p className="mt-1 text-sm text-gray">Nothing recorded yet.</p>
        )}
      </Card>

      {pastUnresolved.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray">
            Past — mark outcome
          </p>
          <p className="text-xs text-gray">
            Recurring times in the last two weeks with nothing recorded —
            e.g. a late cancellation you found out about after the fact.
          </p>
          {pastUnresolved.map((occ) => OutcomeCard(occ))}
        </div>
      ) : null}

      {upcoming.length > 0 ? (
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray">Upcoming — mark outcome</p>
          {upcoming.map((occ) => OutcomeCard(occ))}
        </div>
      ) : null}

      <div className="space-y-2">
        <p className="text-sm font-medium text-gray">History</p>
        {occurrences.length === 0 ? (
          <EmptyState
            title="Nothing recorded yet"
            body="Logged sessions are recorded here automatically. Use the upcoming list above to mark cancellations or reschedules."
          />
        ) : (
          occurrences.map((o) => (
            <Card key={o.id} className="flex items-center justify-between">
              <div>
                <p className="font-medium text-ink">{o.occurrence_date}</p>
                {o.rescheduled_to_date ? (
                  <p className="text-sm text-gray">
                    Rescheduled to {o.rescheduled_to_date}
                  </p>
                ) : null}
                {o.notes ? (
                  <p className="text-sm text-gray">{o.notes}</p>
                ) : null}
              </div>
              <Badge tone={occurrenceBadgeTone(o.status)}>
                {OCCURRENCE_STATUS_LABEL[o.status]}
                {(o.status === "cancelled" || o.status === "late_cancelled") &&
                o.cancelled_by
                  ? o.cancelled_by === "coach"
                    ? " (by you)"
                    : " (by client)"
                  : ""}
              </Badge>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}

function CheckinsTab({
  clientId,
  checkins,
}: {
  clientId: string;
  checkins: Checkin[];
}) {
  return (
    <div className="space-y-4">
      <Link
        href={`/coach/clients/${clientId}/log-checkin`}
        className="inline-block rounded-xl bg-rose px-4 py-2 text-sm font-medium text-white hover:opacity-90"
      >
        + Log check-in
      </Link>

      {checkins.length === 0 ? (
        <EmptyState
          title="No check-ins yet"
          body="Check-ins logged by you or your client will show up here."
        />
      ) : (
        <div className="space-y-3">
          {checkins.map((c) => (
            <Card key={c.id}>
              <div className="flex items-center justify-between">
                <p className="font-medium text-ink">{c.date}</p>
                <Badge tone={c.logged_by === "coach" ? "rose" : "teal"}>
                  logged by {c.logged_by}
                </Badge>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-gray sm:grid-cols-3">
                {c.sleep ? <Field label="Sleep" value={c.sleep} /> : null}
                {c.water ? <Field label="Water" value={c.water} /> : null}
                {c.food ? <Field label="Food" value={c.food} /> : null}
                {c.energy ? <Field label="Energy" value={c.energy} /> : null}
                {c.mood ? <Field label="Mood" value={c.mood} /> : null}
              </dl>
              {c.notes ? (
                <p className="mt-2 text-sm text-ink">{c.notes}</p>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

const WELLNESS_LEVEL_CLASS: Record<number, string> = {
  1: "border-teal bg-teal",
  2: "border-gold bg-gold",
  3: "border-pink bg-pink",
};

function HabitsTab({
  habits,
  habitLogs,
  clientId,
}: {
  habits: ClientHabit[];
  habitLogs: ClientHabitLog[];
  clientId: string;
}) {
  const now = nowInBusinessTz();
  const todayStr = toDateString(now);
  const last7Days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    last7Days.push(toDateString(d));
  }

  const levelByHabitAndDate = new Map(
    habitLogs.map((l) => [`${l.habit_id}:${l.log_date}`, l.level])
  );
  const valueByHabitAndDate = new Map(
    habitLogs.map((l) => [`${l.habit_id}:${l.log_date}`, l.value])
  );

  return (
    <div>
      <p className="text-xs text-gray">
        Client-set colors — <span className="text-teal">teal</span>,{" "}
        <span className="text-gold">gold</span>,{" "}
        <span className="text-pink">pink</span> — whatever level they
        assigned that day for that habit. Quantity habits show the number
        they logged instead.
      </p>
      {habits.length === 0 ? (
        <EmptyState
          title="No habits tracked"
          body="This client hasn't set up any personal habit tracking yet — entirely optional on their end."
        />
      ) : (
        <div className="mt-2 space-y-3">
          {habits.map((h) => (
            <Card key={h.id} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-ink">{h.name}</span>
                  <Badge tone="gray">
                    {HABIT_CATEGORIES.find((c) => c.value === h.category)?.label ?? h.category}
                  </Badge>
                  <span className="text-xs text-gray">{describeFrequency(h)}</span>
                  {h.time_of_day === "evening" ? <Badge tone="purple">🌙 Evening</Badge> : null}
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs text-gray">
                {last7Days.map((d) => {
                  const due = isHabitDueOn(h, d);
                  const level = levelByHabitAndDate.get(`${h.id}:${d}`);
                  const value = valueByHabitAndDate.get(`${h.id}:${d}`);
                  return (
                    <div
                      key={d}
                      className={`${d === todayStr ? "font-semibold text-ink" : ""} ${
                        due ? "" : "opacity-40"
                      }`}
                    >
                      <div>{d.slice(5)}</div>
                      {h.tracking_type === "quantity" ? (
                        <div className="mt-1">{value ?? "–"}</div>
                      ) : (
                        <span
                          className={`mt-1 inline-block h-4 w-4 rounded-full border ${
                            level ? WELLNESS_LEVEL_CLASS[level] : "border-grayLt bg-white"
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
              <Collapsible label="Edit details" labelClassName="text-xs font-medium text-rose">
                <form
                  action={async (formData: FormData) => {
                    "use server";
                    await updateHabitDetailsForClient(clientId, h.id, formData);
                  }}
                  className="grid grid-cols-2 gap-2"
                >
                  <div>
                    <label className="mb-1 block text-xs text-gray">Category</label>
                    <Select name="category" defaultValue={h.category}>
                      {HABIT_CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray">Frequency</label>
                    <Select name="frequency" defaultValue={h.frequency}>
                      {HABIT_FREQUENCIES.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs text-gray">
                      If &quot;Specific days&quot; — which ones
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {FREQUENCY_DAY_LABELS.map((label, dow) => (
                        <label key={dow} className="flex items-center gap-1 text-xs text-ink">
                          <input
                            type="checkbox"
                            name="frequency_days"
                            value={dow}
                            defaultChecked={(h.frequency_days ?? []).includes(dow)}
                            className="h-3.5 w-3.5"
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray">
                      If weekly count — how many
                    </label>
                    <Input
                      type="number"
                      name="frequency_count"
                      min={1}
                      max={7}
                      defaultValue={h.frequency_count ?? ""}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray">Tracking</label>
                    <Select name="tracking_type" defaultValue={h.tracking_type}>
                      <option value="check">Simple check</option>
                      <option value="quantity">A number each day</option>
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray">Target</label>
                    <Input
                      type="number"
                      step="any"
                      name="target_value"
                      defaultValue={h.target_value ?? ""}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-gray">Unit</label>
                    <Input name="target_unit" defaultValue={h.target_unit ?? ""} />
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs text-gray">When</label>
                    <Select name="time_of_day" defaultValue={h.time_of_day}>
                      {HABIT_TIMES_OF_DAY.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                    <p className="mt-1 text-xs text-gray">
                      An evening/nighttime routine prompts the client the next morning about
                      last night, not today.
                    </p>
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs text-gray">Notes</label>
                    <Textarea name="instructions" rows={2} defaultValue={h.instructions ?? ""} />
                  </div>
                  <div className="col-span-2">
                    <Button type="submit" variant="secondary">
                      Save
                    </Button>
                  </div>
                </form>
              </Collapsible>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function SymptomsTab({ symptomLogs }: { symptomLogs: SharedSymptomDayLog[] }) {
  const now = nowInBusinessTz();
  const last7Days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - i);
    last7Days.push(toDateString(d));
  }

  const nameBySymptomId = new Map<string, string>();
  for (const l of symptomLogs) {
    if (l.client_symptoms?.name) nameBySymptomId.set(l.symptom_id, l.client_symptoms.name);
  }
  const symptomIds = [...nameBySymptomId.keys()];

  const logByKey = new Map(
    symptomLogs.map((l) => [`${l.symptom_id}:${l.log_date}`, l])
  );
  const notedLogs = symptomLogs.filter((l) => l.note);

  return (
    <div>
      <p className="text-xs text-gray">
        Clients keep this mainly for their own doctor/PT visits — you only
        see a day once they choose to share it.
      </p>
      {symptomIds.length === 0 ? (
        <EmptyState
          title="Nothing shared yet"
          body="No shared symptom entries from this client in the last 7 days."
        />
      ) : (
        <Card className="mt-2 space-y-3">
          <div className="grid grid-cols-[1fr_repeat(7,1.75rem)] items-center gap-x-1 gap-y-2 text-xs text-gray">
            <div />
            {last7Days.map((d) => (
              <div key={d} className="text-center">
                {d.slice(5)}
              </div>
            ))}
            {symptomIds.map((sid) => (
              <Fragment key={sid}>
                <span className="truncate text-sm text-ink">
                  {nameBySymptomId.get(sid)}
                </span>
                {last7Days.map((d) => {
                  const log = logByKey.get(`${sid}:${d}`);
                  return (
                    <div key={`${sid}-${d}`} className="flex justify-center">
                      <span
                        className={`inline-block h-4 w-4 rounded-full border ${
                          log?.level
                            ? WELLNESS_LEVEL_CLASS[log.level]
                            : "border-grayLt bg-white"
                        }`}
                      />
                    </div>
                  );
                })}
              </Fragment>
            ))}
          </div>
          {notedLogs.length > 0 ? (
            <div className="space-y-1 border-t border-grayLt pt-2">
              {notedLogs.map((l) => (
                <p key={l.id} className="text-xs text-ink">
                  <span className="text-gray">
                    {l.log_date} — {nameBySymptomId.get(l.symptom_id)}:
                  </span>{" "}
                  {l.note}
                </p>
              ))}
            </div>
          ) : null}
        </Card>
      )}
    </div>
  );
}

function groupNutritionLogsByDate(
  logs: ClientNutritionLog[]
): { date: string; entries: ClientNutritionLog[] }[] {
  const byDate = new Map<string, ClientNutritionLog[]>();
  for (const log of logs) {
    const list = byDate.get(log.log_date);
    if (list) list.push(log);
    else byDate.set(log.log_date, [log]);
  }
  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, entries]) => ({
      date,
      entries: entries
        .slice()
        .sort((a, b) => a.created_at.localeCompare(b.created_at)),
    }));
}

function sumNutritionTotals(entries: ClientNutritionLog[]) {
  const fields = ["calories", "protein_g", "carbs_g", "fat_g"] as const;
  const totals: Record<(typeof fields)[number], number | null> = {
    calories: null,
    protein_g: null,
    carbs_g: null,
    fat_g: null,
  };
  for (const field of fields) {
    const sum = entries.reduce((acc, e) => acc + (e[field] ?? 0), 0);
    const anySet = entries.some((e) => e[field] != null);
    totals[field] = anySet ? Math.round(sum) : null;
  }
  return totals.calories != null || totals.protein_g != null || totals.carbs_g != null || totals.fat_g != null
    ? totals
    : null;
}

function foodCautions(
  intake: ClientIntake | null,
  minorConsent: ClientMinorConsent | null
): string[] {
  return [
    intake?.eating_disorder_history ? "Eating disorder history" : null,
    intake?.diabetes ? "Diabetes" : null,
    intake?.mcas ? "MCAS (food triggers are common)" : null,
    intake?.pregnancy_postpartum ? "Pregnancy/postpartum" : null,
    intake?.nutrition_notes ? `Nutrition notes: ${intake.nutrition_notes}` : null,
    minorConsent?.other_conditions_meds_allergies
      ? `Conditions, medications, or allergies: ${minorConsent.other_conditions_meds_allergies}`
      : null,
  ].filter((c): c is string => c !== null);
}

async function MealSuggestionsSection({
  clientId,
  supabase,
  cautions,
}: {
  clientId: string;
  supabase: Awaited<ReturnType<typeof createClient>>;
  cautions: string[];
}) {
  const [{ data: sent }, { data: recent }] = await Promise.all([
    supabase
      .from("meal_suggestions")
      .select("*")
      .eq("client_id", clientId)
      .order("created_at", { ascending: false })
      .limit(20) as unknown as Promise<{ data: MealSuggestion[] | null }>,
    supabase
      .from("meal_suggestions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200) as unknown as Promise<{ data: MealSuggestion[] | null }>,
  ]);
  const sentIds = (sent ?? []).map((s) => s.id);
  const { data: logs } = sentIds.length
    ? ((await supabase
        .from("client_nutrition_logs")
        .select("meal_suggestion_id")
        .in("meal_suggestion_id", sentIds)) as {
        data: { meal_suggestion_id: string }[] | null;
      })
    : { data: [] };
  const eatenCount = new Map<string, number>();
  for (const l of logs ?? []) {
    eatenCount.set(l.meal_suggestion_id, (eatenCount.get(l.meal_suggestion_id) ?? 0) + 1);
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray">
        Optional ideas, not a meal plan. They show on the client&apos;s nutrition page, and the
        client gets a notification if they have those turned on.
      </p>
      {cautions.length > 0 ? (
        <div className="rounded-lg border border-gold/50 bg-gold/5 p-2.5 text-xs text-ink">
          <p className="font-medium">Keep in mind</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {cautions.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <MealSuggestionForm clientId={clientId} pastIdeas={distinctIdeas(recent ?? [])} />
      {(sent ?? []).length > 0 ? (
        <div>
          <p className="text-xs font-medium text-gray">Sent to this client</p>
          <div className="mt-1 divide-y divide-grayLt">
            {sent!.map((s) => {
              const eaten = eatenCount.get(s.id) ?? 0;
              return (
                <div key={s.id} className="flex items-start justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{s.title}</p>
                    <p className="text-xs text-gray">
                      {[mealTypeLabel(s.meal_type), `sent ${new Date(s.created_at).toLocaleDateString("en-US", { timeZone: BUSINESS_TIMEZONE })}`]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {s.details ? (
                      <p className="mt-1 whitespace-pre-line text-sm text-ink">{s.details}</p>
                    ) : null}
                    {s.note ? <p className="mt-1 text-sm italic text-gray">{s.note}</p> : null}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {eaten > 0 ? (
                      <Badge tone="teal">{eaten > 1 ? `Ate it ${eaten}×` : "Ate it"}</Badge>
                    ) : null}
                    {s.dismissed_at ? <Badge tone="gray">Not for them</Badge> : null}
                    <form
                      action={async () => {
                        "use server";
                        await deleteMealSuggestion(clientId, s.id);
                      }}
                    >
                      <ConfirmButton
                        variant="ghost"
                        confirmText="Remove this idea? It disappears from the client's page too. Anything they already logged stays."
                        className="text-xs text-gray hover:text-pink"
                      >
                        Remove
                      </ConfirmButton>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

async function NutritionTab({
  nutritionLogs,
  recipes,
  supabase,
  clientId,
  replyByItemKey,
}: {
  nutritionLogs: ClientNutritionLog[];
  recipes: ClientRecipe[];
  supabase: Awaited<ReturnType<typeof createClient>>;
  clientId: string;
  replyByItemKey: Map<string, CoachItemReply>;
}) {
  const photoPaths = [
    ...new Set(nutritionLogs.map((n) => n.photo_path).filter(Boolean)),
  ] as string[];
  const photoUrlByPath = new Map<string, string>();
  if (photoPaths.length > 0) {
    await Promise.all(
      photoPaths.map(async (path) => {
        const { data } = await supabase.storage
          .from("form-checks")
          .createSignedUrl(path, 3600);
        if (data?.signedUrl) photoUrlByPath.set(path, data.signedUrl);
      })
    );
  }

  return (
    <div>
      {recipes.length > 0 && (
        <div className="mb-3 space-y-2">
          <p className="text-xs text-gray">Client&apos;s saved recipes</p>
          {recipes.map((r) => {
            const per = perServing(r);
            return (
              <Card key={r.id} className="py-2">
                <p className="text-sm font-medium text-ink">
                  {r.name} <span className="text-xs text-gray">· {r.servings} servings</span>
                </p>
                <p className="mt-0.5 text-xs text-gray">
                  per serving:{" "}
                  {[
                    per.calories != null ? `${per.calories} cal` : null,
                    per.protein_g != null ? `${per.protein_g}g protein` : null,
                    per.carbs_g != null ? `${per.carbs_g}g carbs` : null,
                    per.fat_g != null ? `${per.fat_g}g fat` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </Card>
            );
          })}
        </div>
      )}
      {nutritionLogs.length === 0 ? (
        <EmptyState
          title="No nutrition entries yet"
          body="This client hasn't logged any meals in their tracker yet."
        />
      ) : (
        <div className="mt-2 space-y-2">
          {groupNutritionLogsByDate(nutritionLogs).map((day) => {
            const dayTotals = sumNutritionTotals(day.entries);
            return (
              <Card key={day.date}>
                <div className="flex items-center justify-between">
                  <p className="font-medium text-ink">{day.date}</p>
                  {dayTotals ? (
                    <p className="text-xs text-gray">
                      {[
                        dayTotals.calories != null ? `${dayTotals.calories} cal` : null,
                        dayTotals.protein_g != null ? `${dayTotals.protein_g}g protein` : null,
                        dayTotals.carbs_g != null ? `${dayTotals.carbs_g}g carbs` : null,
                        dayTotals.fat_g != null ? `${dayTotals.fat_g}g fat` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : null}
                </div>
                <div className="mt-2 divide-y divide-grayLt">
                  {day.entries.map((n) => (
                    <div key={n.id} className="py-2 first:pt-0 last:pb-0">
                      <p className="text-sm font-medium text-ink">
                        {n.meal_label || "Meal"}
                      </p>
                      {n.photo_path && photoUrlByPath.has(n.photo_path) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photoUrlByPath.get(n.photo_path)}
                          alt="Food photo"
                          className="mt-2 max-h-64 w-full rounded-xl object-cover"
                        />
                      ) : null}
                      {n.description ? (
                        <p className="mt-1 text-sm text-ink">{n.description}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-gray">
                        {[
                          n.hunger_before ? `hunger ${n.hunger_before}/10` : null,
                          n.fullness_after ? `fullness ${n.fullness_after}/10` : null,
                          n.satisfaction ? `satisfaction ${n.satisfaction}/5` : null,
                          n.calories ? `${n.calories} cal` : null,
                          n.protein_g ? `${n.protein_g}g protein` : null,
                          n.carbs_g ? `${n.carbs_g}g carbs` : null,
                          n.fat_g ? `${n.fat_g}g fat` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {n.notes ? (
                        <p className="mt-1 text-sm text-gray">{n.notes}</p>
                      ) : null}
                      <ItemReplyEditor
                        clientId={clientId}
                        itemType="nutrition"
                        itemId={n.id}
                        initialEmoji={replyByItemKey.get(`nutrition:${n.id}`)?.emoji ?? null}
                        initialNote={replyByItemKey.get(`nutrition:${n.id}`)?.note ?? null}
                      />
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function MilestonesSection({
  clientId,
  milestones,
}: {
  clientId: string;
  milestones: ClientMilestone[];
}) {
  const boundAddMilestone = addMilestone.bind(null, clientId);
  const upcoming = milestones.filter((m) => !m.achieved_at);
  const achieved = milestones.filter((m) => m.achieved_at);

  return (
    <div className="space-y-6">
      <Card>
        <p className="mb-2 text-sm font-medium text-ink">Add a milestone</p>
        <form action={boundAddMilestone} className="space-y-3">
          <Input name="title" required placeholder="e.g. First pain-free squat" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs text-gray">
                Target date (optional)
              </label>
              <Input name="target_date" type="date" />
            </div>
          </div>
          <Textarea name="notes" rows={2} placeholder="Notes (optional)" />
          <Button type="submit" variant="secondary">
            Add milestone
          </Button>
        </form>
      </Card>

      <div>
        <p className="mb-2 text-sm font-medium text-gray">
          To look forward to
        </p>
        {upcoming.length === 0 ? (
          <EmptyState
            title="No milestones set"
            body="Give them something concrete to look forward to and celebrate hitting."
          />
        ) : (
          <div className="space-y-2">
            {upcoming.map((m) => (
              <Card key={m.id}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-ink">{m.title}</p>
                    {m.target_date ? (
                      <p className="text-sm text-gray">Target: {m.target_date}</p>
                    ) : null}
                    {m.notes ? (
                      <p className="mt-1 text-sm text-gray">{m.notes}</p>
                    ) : null}
                  </div>
                  <form
                    action={async () => {
                      "use server";
                      await deleteMilestone(clientId, m.id);
                    }}
                  >
                    <button
                      type="submit"
                      className="shrink-0 text-xs text-gray hover:text-pink"
                    >
                      Remove
                    </button>
                  </form>
                </div>
                <form
                  action={markMilestoneAchieved.bind(null, clientId, m.id)}
                  className="mt-3 flex gap-2 border-t border-grayLt pt-3"
                >
                  <Input
                    name="achieved_note"
                    placeholder="A note to send along with it (optional)"
                    className="flex-1"
                  />
                  <Button type="submit">🎉 Mark achieved</Button>
                </form>
              </Card>
            ))}
          </div>
        )}
      </div>

      {achieved.length > 0 ? (
        <div>
          <p className="mb-2 text-sm font-medium text-gray">Celebrated 🎉</p>
          <div className="space-y-2">
            {achieved.map((m) => (
              <Card key={m.id} className="border-gold/40 bg-gold/5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-ink">{m.title}</p>
                    <p className="text-sm text-gray">
                      Achieved{" "}
                      {m.achieved_at
                        ? new Date(m.achieved_at).toLocaleDateString()
                        : ""}
                    </p>
                    {m.achieved_note ? (
                      <p className="mt-1 text-sm text-ink">{m.achieved_note}</p>
                    ) : null}
                  </div>
                  <form
                    action={async () => {
                      "use server";
                      await unmarkMilestoneAchieved(clientId, m.id);
                    }}
                  >
                    <button
                      type="submit"
                      className="shrink-0 text-xs text-gray hover:text-ink"
                    >
                      Undo
                    </button>
                  </form>
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MeasurementsTab({
  clientId,
  measurements,
  serviceCheckins,
  progressPhotos,
  progressPhotoUrlByPath,
}: {
  clientId: string;
  measurements: Measurement[];
  serviceCheckins: ServiceCheckin[];
  progressPhotos: ClientProgressPhoto[];
  progressPhotoUrlByPath: Map<string, string>;
}) {
  const weights = measurements
    .slice()
    .reverse()
    .filter((m) => m.weight != null)
    .map((m) => m.weight as number);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Link
          href={`/coach/clients/${clientId}/checkin`}
          className="inline-block rounded-xl bg-rose px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          + Check-in
        </Link>
        <Link
          href={`/coach/clients/${clientId}/log-measurement`}
          className="inline-block rounded-xl border border-grayLt bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-bg"
        >
          Just measurements
        </Link>
      </div>

      <div className="space-y-3">
        <p className="text-sm font-medium text-gray">Progress photos</p>
        {progressPhotos.length === 0 ? (
          <EmptyState
            title="No progress photos yet"
            body="Client-uploaded — they add these themselves from their own Progress page."
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {progressPhotos.map((p) => (
              <div key={p.id} className="space-y-1">
                {progressPhotoUrlByPath.has(p.photo_path) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={progressPhotoUrlByPath.get(p.photo_path)}
                    alt={`Progress photo ${p.date}`}
                    className="aspect-square w-full rounded-xl object-cover"
                  />
                ) : null}
                <p className="text-xs text-gray">
                  {p.date}
                  {p.angle ? ` · ${p.angle}` : ""}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {measurements.length === 0 ? (
        <EmptyState
          title="No measurements yet"
          body="Log the first measurement to start tracking trends."
        />
      ) : (
        <>
          {weights.length >= 2 ? (
            <Card>
              <p className="text-sm font-medium text-gray">Weight trend</p>
              <Sparkline values={weights} />
            </Card>
          ) : null}

          <div className="space-y-3">
            {measurements.map((m, i) => {
              const previous = measurements[i + 1] ?? null;
              return (
                <Card key={m.id}>
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-ink">{m.date}</p>
                    <Badge tone={m.logged_by === "coach" ? "rose" : "teal"}>
                      logged by {m.logged_by}
                    </Badge>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                    <DeltaField label="Weight" value={m.weight} previous={previous?.weight ?? null} unit="lb" />
                    <DeltaField label="Neck" value={m.neck} previous={previous?.neck ?? null} unit="in" />
                    <DeltaField label="Chest" value={m.chest} previous={previous?.chest ?? null} unit="in" />
                    <DeltaField label="Waist" value={m.waist} previous={previous?.waist ?? null} unit="in" />
                    <DeltaField label="Hips" value={m.hips} previous={previous?.hips ?? null} unit="in" />
                    <DeltaField label="Thigh L" value={m.thigh_l} previous={previous?.thigh_l ?? null} unit="in" />
                    <DeltaField label="Thigh R" value={m.thigh_r} previous={previous?.thigh_r ?? null} unit="in" />
                    <DeltaField label="Bicep L" value={m.bicep_l} previous={previous?.bicep_l ?? null} unit="in" />
                    <DeltaField label="Bicep R" value={m.bicep_r} previous={previous?.bicep_r ?? null} unit="in" />
                  </dl>
                  {m.notes ? (
                    <p className="mt-2 text-sm text-ink">{m.notes}</p>
                  ) : null}
                  <form
                    action={async () => {
                      "use server";
                      await deleteMeasurement(clientId, m.id);
                    }}
                    className="mt-2"
                  >
                    <ConfirmButton
                      variant="ghost"
                      confirmText="Delete this measurement entry? This can't be undone."
                      className="text-xs text-gray hover:text-pink"
                    >
                      Delete
                    </ConfirmButton>
                  </form>
                </Card>
              );
            })}
          </div>
        </>
      )}

      <div>
        <p className="mb-2 text-sm font-medium text-gray">
          Service check-ins
        </p>
        {serviceCheckins.length === 0 ? (
          <EmptyState
            title="No service check-ins yet"
            body="Your client's monthly satisfaction check-ins will show up here."
          />
        ) : (
          <div className="space-y-3">
            {serviceCheckins.map((sc) => (
              <Card key={sc.id}>
                <div className="flex items-center justify-between">
                  <p className="font-medium text-ink">{sc.date}</p>
                  <div className="flex items-center gap-2">
                    {sc.testimonial_consent ? (
                      <Badge tone="teal">ok to quote</Badge>
                    ) : null}
                    {sc.satisfaction != null ? (
                      <Badge tone="gold">{sc.satisfaction}/5</Badge>
                    ) : null}
                  </div>
                </div>
                {sc.what_working ? (
                  <p className="mt-2 text-sm text-ink">
                    <span className="font-medium">Working well:</span>{" "}
                    {sc.what_working}
                  </p>
                ) : null}
                {sc.what_would_help ? (
                  <p className="mt-1 text-sm text-ink">
                    <span className="font-medium">Would help:</span>{" "}
                    {sc.what_would_help}
                  </p>
                ) : null}
                {sc.anything_else ? (
                  <p className="mt-1 text-sm text-ink">
                    <span className="font-medium">Anything else:</span>{" "}
                    {sc.anything_else}
                  </p>
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-gray/70">
        {label}
      </dt>
      <dd className="text-ink">{value}</dd>
    </div>
  );
}


function RequestsTab({
  clientId,
  requests,
  payments,
}: {
  clientId: string;
  requests: SessionRequest[];
  payments: Payment[];
}) {
  if (requests.length === 0) {
    return (
      <EmptyState
        title="No time requests"
        body="When this client requests a session time, it'll show up here."
      />
    );
  }
  const paymentByRequestId = new Map(
    payments.filter((p) => p.request_id).map((p) => [p.request_id as string, p])
  );
  return (
    <div className="space-y-3">
      {requests.map((r) => {
        const linkedPayment =
          r.request_type === "video_session" ? paymentByRequestId.get(r.id) : undefined;
        return (
          <Card key={r.id}>
            <div className="flex items-center justify-between">
              <div>
                {r.request_type === "class_interest" ? (
                  <p className="text-xs font-medium text-rose">Class/workshop interest</p>
                ) : r.request_type === "video_session" ? (
                  <p className="text-xs font-medium text-rose">
                    Video session ({CALL_DURATION_MINUTES} min)
                  </p>
                ) : r.request_type === "checkin_call" ? (
                  <p className="text-xs font-medium text-rose">
                    {CALL_DURATION_MINUTES}-minute check-in call
                  </p>
                ) : r.reschedule_from_date ? (
                  <p className="text-xs font-medium text-rose">
                    Reschedule from {r.reschedule_from_date} →
                  </p>
                ) : null}
                <p className="font-medium text-ink">
                  {r.preferred_date}
                  {r.preferred_time ? ` at ${r.preferred_time}` : ""}
                </p>
                {r.note ? (
                  <p className="mt-1 text-sm text-gray">{r.note}</p>
                ) : null}
              </div>
              <div className="flex flex-col items-end gap-1">
                <StatusBadge status={r.status} />
                {linkedPayment ? (
                  <Badge tone={linkedPayment.paid_on ? "green" : "gold"}>
                    ${Number(linkedPayment.amount).toFixed(2)}{" "}
                    {linkedPayment.paid_on ? "paid" : "unpaid"}
                  </Badge>
                ) : null}
              </div>
            </div>
            {r.status === "pending" ? (
              <div className="mt-3 flex gap-2">
                {linkedPayment && !linkedPayment.paid_on ? (
                  <form
                    action={async () => {
                      "use server";
                      await confirmVideoSessionRequest(r.id, clientId, linkedPayment.id);
                    }}
                  >
                    <Button type="submit">Mark paid &amp; confirm</Button>
                  </form>
                ) : (
                  <form
                    action={async () => {
                      "use server";
                      await setRequestStatus(r.id, clientId, "confirmed");
                    }}
                  >
                    <Button type="submit">Confirm</Button>
                  </form>
                )}
                <form
                  action={async () => {
                    "use server";
                    await setRequestStatus(r.id, clientId, "declined");
                  }}
                >
                  <Button type="submit" variant="danger">
                    Decline
                  </Button>
                </form>
              </div>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}

function PaymentsTab({
  clientId,
  payments,
  compPackage,
}: {
  clientId: string;
  payments: Payment[];
  compPackage: CompSessionPackage | null;
}) {
  const today = toDateString(new Date());

  return (
    <div className="space-y-4">
      <CompPackageCard clientId={clientId} compPackage={compPackage} />

      <Link
        href={`/coach/clients/${clientId}/payments/new`}
        className="inline-block rounded-xl bg-rose px-4 py-2 text-sm font-medium text-white hover:opacity-90"
      >
        + Add payment due
      </Link>

      {payments.length === 0 ? (
        <EmptyState
          title="No payments tracked yet"
          body="Add what this client owes and the app will remind them by email as it comes due."
        />
      ) : (
        <div className="space-y-3">
          {payments.map((p) => {
            const overdue = !p.paid_on && !p.waived_on && p.due_date < today;
            return (
              <Card
                key={p.id}
                className={overdue ? "border-pink/40 bg-pink/5" : ""}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-ink">{p.description}</p>
                    {p.kind === "barter" ? (
                      <Badge tone="teal">barter</Badge>
                    ) : p.kind === "retainer" ? (
                      <Badge tone="gray">retainer</Badge>
                    ) : null}
                  </div>
                  {p.paid_on ? (
                    <Badge tone="green">paid {p.paid_on}</Badge>
                  ) : p.waived_on ? (
                    <Badge tone="gray">waived</Badge>
                  ) : overdue ? (
                    <Badge tone="pink">overdue</Badge>
                  ) : (
                    <Badge tone="gold">due {p.due_date}</Badge>
                  )}
                </div>
                <p className="mt-1 text-lg font-semibold text-ink">
                  ${Number(p.amount).toFixed(2)}
                </p>
                {!p.paid_on && !p.waived_on ? (
                  <div className="mt-3 flex gap-2">
                    <form
                      action={async () => {
                        "use server";
                        await markPaymentPaid(p.id, clientId);
                      }}
                    >
                      <Button type="submit" variant="secondary">
                        Mark paid
                      </Button>
                    </form>
                    <form
                      action={async () => {
                        "use server";
                        await waivePayment(p.id, clientId);
                      }}
                    >
                      <Button type="submit" variant="secondary">
                        Waive
                      </Button>
                    </form>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CompPackageCard({
  clientId,
  compPackage,
}: {
  clientId: string;
  compPackage: CompSessionPackage | null;
}) {
  if (!compPackage) {
    return (
      <Link
        href={`/coach/clients/${clientId}/comp-package/new`}
        className="inline-block rounded-xl border border-grayLt px-4 py-2 text-sm font-medium text-ink hover:bg-bg"
      >
        + Start a comp session package
      </Link>
    );
  }

  const hasDiscountPhase =
    compPackage.discount_rate != null && compPackage.discount_sessions_total > 0;
  const converted = !!compPackage.signed_on_recurring_at;

  return (
    <Card className="border-gold/40 bg-gold/5">
      <div className="flex items-center justify-between">
        <p className="font-medium text-ink">{compPackage.label}</p>
        <Badge tone="gold">comp package</Badge>
      </div>
      <p className="mt-2 text-sm text-ink">
        {compPackage.comp_sessions_used} of {compPackage.comp_sessions_total} comp
        sessions used (${Number(compPackage.session_value).toFixed(2)} each)
      </p>
      {hasDiscountPhase ? (
        <p className="mt-1 text-sm text-gray">
          {converted
            ? `${compPackage.discount_sessions_used} of ${compPackage.discount_sessions_total} discounted sessions used ($${Number(compPackage.discount_rate).toFixed(2)} each)`
            : `If they sign on for recurring training: ${compPackage.discount_sessions_total} sessions at $${Number(compPackage.discount_rate).toFixed(2)} each`}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {!converted ? (
          <form
            action={async () => {
              "use server";
              await markCompPackageConverted(compPackage.id, clientId);
            }}
          >
            <Button type="submit" variant="secondary">
              Mark signed on for recurring training
            </Button>
          </form>
        ) : null}
        <form
          action={async () => {
            "use server";
            await cancelCompPackage(compPackage.id, clientId);
          }}
        >
          <ConfirmButton
            variant="ghost"
            confirmText="Cancel this comp package? This restores their prior session rate."
          >
            Cancel package
          </ConfirmButton>
        </form>
      </div>
    </Card>
  );
}

function StatusBadge({ status }: { status: SessionRequest["status"] }) {
  const tone =
    status === "confirmed" ? "green" : status === "declined" ? "pink" : "gold";
  return <Badge tone={tone}>{status}</Badge>;
}
