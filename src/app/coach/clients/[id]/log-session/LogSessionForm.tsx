"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { addHabitForClient, addMilestone, logSession, updateSession } from "@/app/coach/actions";
import { Badge, Button, Card, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { BodyMapInput } from "@/components/body-map";
import { WeightInput } from "@/components/weight-input";
import { ExerciseAutocomplete, type ExerciseLibraryEntry } from "@/components/exercise-autocomplete";
import { PHASES } from "@/lib/constants";
import { LOG_ENTRY_KIND_LABEL, LOG_ENTRY_KIND_TONE, type LogEntry } from "@/lib/log-entries";
import { NUTRITION_SESSION_FIELDS } from "@/lib/nutrition-session";
import type {
  BodyMapMarker,
  CompSessionPackage,
  NutritionSessionDetails,
  SessionEntry,
  SessionType,
  TrainingSession,
} from "@/lib/types";

export interface ProgramDayOption {
  id: string;
  phase: string;
  dayNumber: number;
  label: string;
  exercises: { exercise: string; sets: string; reps: string }[];
}

export interface ExistingSession {
  id: string;
  day_label: string;
  date: string;
  session_type: SessionType;
  entries: SessionEntry[];
  rating: number | null;
  day_notes: string | null;
  payment_status: "paid" | "unpaid" | "waived" | null;
  payment_amount: number | null;
  body_map: BodyMapMarker[] | null;
  nutrition_details: NutritionSessionDetails | null;
  coached: boolean;
  workout_name: string | null;
}

interface Row {
  id: string;
  exercise: string;
  sets: string;
  reps: string;
  weight: string;
  notes: string;
  existingMediaPath?: string;
  exerciseId?: string;
}

const BLANK_ROWS = 6;

function newRowId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

function rowsFromEntries(entries: SessionEntry[]): Row[] {
  const filled = entries.map((e) => ({
    id: newRowId(),
    exercise: e.exercise,
    sets: e.sets,
    reps: e.reps,
    weight: e.weight,
    notes: e.notes ?? "",
    existingMediaPath: e.media_path ?? undefined,
    exerciseId: e.exercise_id ?? undefined,
  }));
  return [...filled, ...blankRows(2)];
}

const SESSION_TYPES: { id: SessionType; label: string }[] = [
  { id: "program", label: "Program day" },
  { id: "freestyle", label: "Freestyle workout" },
  { id: "conversation", label: "Conversation" },
  { id: "recovery", label: "Recovery" },
  { id: "assessment", label: "Measurements / screening" },
  { id: "nutritionist", label: "Nutritionist session" },
];

const NOTES_LABEL: Record<SessionType, string> = {
  program: "Notes",
  freestyle: "Notes",
  conversation: "What did you talk about? What's the plan for their week?",
  recovery: "Notes",
  assessment: "Movement screening / measurement findings",
  nutritionist: "What was discussed? What's the nutrition plan going forward?",
};

function blankRows(count: number): Row[] {
  return Array.from({ length: count }, () => ({
    id: newRowId(),
    exercise: "",
    sets: "",
    reps: "",
    weight: "",
    notes: "",
  }));
}

export function LogSessionForm({
  clientId,
  today,
  programDayOptions,
  defaultPhase,
  lastEntry,
  lastEntryReply = null,
  lastWorkout = null,
  existingSession,
  activeCompPackage = null,
  sessionRate = null,
  exerciseLibrary = [],
}: {
  clientId: string;
  today: string;
  programDayOptions: ProgramDayOption[];
  defaultPhase: string;
  lastEntry: LogEntry | null;
  lastEntryReply?: { emoji: string | null; note: string | null } | null;
  // The last actual logged workout (sessions table, coach or solo),
  // independent of lastEntry -- lastEntry is whichever of a session or a
  // more-recent unstructured activity came last chronologically, so if
  // she logged a walk yesterday, lastEntry has no exercises to build
  // from at all even though the client trained with real exercises a few
  // days before that. This is always that most recent real workout, so
  // there's still something to start from or progress off of.
  lastWorkout?: TrainingSession | null;
  existingSession?: ExistingSession | null;
  activeCompPackage?: CompSessionPackage | null;
  sessionRate?: number | null;
  exerciseLibrary?: ExerciseLibraryEntry[];
}) {
  const compRemaining = activeCompPackage
    ? activeCompPackage.comp_sessions_total - activeCompPackage.comp_sessions_used
    : 0;
  const discountRemaining =
    activeCompPackage?.signed_on_recurring_at && activeCompPackage.discount_rate != null
      ? activeCompPackage.discount_sessions_total - activeCompPackage.discount_sessions_used
      : 0;
  // Only offered on a NEW session -- editing an already-logged one doesn't
  // show this, since undoing/re-applying a comp-package use on edit would
  // need counter-reversal logic this build doesn't have.
  const showCompPackagePicker =
    !existingSession && !!activeCompPackage && (compRemaining > 0 || discountRemaining > 0);
  const availablePhases = useMemo(
    () =>
      PHASES.filter((p) =>
        programDayOptions.some((d) => d.phase === p.id)
      ),
    [programDayOptions]
  );

  const [sessionType, setSessionType] = useState<SessionType>(
    existingSession?.session_type ?? (availablePhases.length > 0 ? "program" : "freestyle")
  );
  const [phase, setPhase] = useState(
    availablePhases.some((p) => p.id === defaultPhase)
      ? defaultPhase
      : availablePhases[0]?.id ?? ""
  );
  const [dayLabel, setDayLabel] = useState(existingSession?.day_label ?? "");
  const [workoutName, setWorkoutName] = useState(existingSession?.workout_name ?? "");
  const [rows, setRows] = useState<Row[]>(
    existingSession ? rowsFromEntries(existingSession.entries) : blankRows(BLANK_ROWS)
  );
  const [recoveryDescription, setRecoveryDescription] = useState(
    existingSession?.session_type === "recovery"
      ? existingSession.entries[0]?.exercise ?? ""
      : ""
  );
  const [paymentStatus, setPaymentStatus] = useState<"" | "paid" | "unpaid" | "waived">(
    existingSession?.payment_status ?? ""
  );
  const [activeDayKey, setActiveDayKey] = useState<string | null>(null);
  // Snapshot of the exercise/sets/reps she started from when she applied a
  // program day -- compared against the current rows to tell whether she's
  // changed anything worth offering to make permanent. Only exercise/sets/
  // reps count; weight and per-exercise notes are expected to vary every
  // session and shouldn't trigger the prompt.
  const [originalDayRows, setOriginalDayRows] = useState<
    { exercise: string; sets: string; reps: string }[] | null
  >(null);
  const [makePermanent, setMakePermanent] = useState(false);
  const [addToProgram, setAddToProgram] = useState(false);
  const [addToProgramDayId, setAddToProgramDayId] = useState("");
  const [habitName, setHabitName] = useState("");
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [dayLabelTouched, setDayLabelTouched] = useState(!!existingSession);

  const boundLogSession = existingSession
    ? updateSession.bind(null, clientId, existingSession.id)
    : logSession.bind(null, clientId);
  const boundAddHabit = addHabitForClient.bind(null, clientId);
  const boundAddMilestone = addMilestone.bind(null, clientId);

  const daysForPhase = programDayOptions.filter((d) => d.phase === phase);
  const showExerciseGrid = sessionType === "program" || sessionType === "freestyle";
  const showWorkoutNameField = sessionType === "freestyle";
  const showRecoveryField = sessionType === "recovery";
  const showProgramPicker = sessionType === "program" && availablePhases.length > 0;
  const showNutritionFields = sessionType === "nutritionist";

  const activeProgramDay = activeDayKey
    ? programDayOptions.find((d) => `${d.phase}-${d.dayNumber}` === activeDayKey) ?? null
    : null;

  // Only exercise/sets/reps count toward "has she changed the program" --
  // weight and per-exercise notes are expected to differ every session.
  const filledRows = rows
    .filter((r) => r.exercise.trim())
    .map((r) => ({ exercise: r.exercise.trim(), sets: r.sets.trim(), reps: r.reps.trim() }));
  const hasDivergedFromProgramDay =
    sessionType === "program" &&
    !existingSession &&
    !!activeProgramDay &&
    !!originalDayRows &&
    JSON.stringify(filledRows) !== JSON.stringify(originalDayRows);

  function applyDay(day: ProgramDayOption) {
    setActiveDayKey(`${day.phase}-${day.dayNumber}`);
    setDayLabel(day.label);
    setDayLabelTouched(true);
    const filled = day.exercises.map((e) => ({
      id: newRowId(),
      exercise: e.exercise,
      sets: e.sets,
      reps: e.reps,
      weight: "",
      notes: "",
    }));
    setRows([...filled, ...blankRows(2)]);
    setOriginalDayRows(day.exercises.map((e) => ({ ...e })));
    setMakePermanent(false);
  }

  function applyLastEntry() {
    if (!lastEntry?.session) return;
    setSessionType("program");
    setActiveDayKey(null);
    setDayLabel(lastEntry.session.day_label);
    setDayLabelTouched(true);
    const filled = lastEntry.session.entries.map((e) => ({
      id: newRowId(),
      exercise: e.exercise,
      sets: e.sets,
      reps: e.reps,
      weight: "",
      notes: "",
      exerciseId: e.exercise_id ?? undefined,
    }));
    setRows([...filled, ...blankRows(2)]);
  }

  function applyLastWorkout() {
    if (!lastWorkout) return;
    setSessionType("program");
    setActiveDayKey(null);
    setDayLabel(lastWorkout.day_label);
    setDayLabelTouched(true);
    const filled = lastWorkout.entries.map((e) => ({
      id: newRowId(),
      exercise: e.exercise,
      sets: e.sets,
      reps: e.reps,
      weight: "",
      notes: "",
      exerciseId: e.exercise_id ?? undefined,
    }));
    setRows([...filled, ...blankRows(2)]);
  }

  function clearTemplate() {
    setActiveDayKey(null);
    setDayLabel("");
    setRows(blankRows(BLANK_ROWS));
    setOriginalDayRows(null);
    setMakePermanent(false);
  }

  function updateRow(i: number, field: keyof Row, value: string) {
    setRows((prev) =>
      prev.map((r, idx) => {
        if (idx !== i) return r;
        // Typing the exercise name freehand (rather than picking a
        // suggestion) means it's no longer guaranteed to match that exact
        // library entry, so the link is dropped rather than left stale.
        if (field === "exercise") return { ...r, exercise: value, exerciseId: undefined };
        return { ...r, [field]: value };
      })
    );
  }

  function selectExerciseForRow(i: number, exercise: ExerciseLibraryEntry) {
    setRows((prev) =>
      prev.map((r, idx) =>
        idx === i ? { ...r, exercise: exercise.name, exerciseId: exercise.id } : r
      )
    );
  }

  function moveRow(i: number, direction: -1 | 1) {
    setRows((prev) => {
      const j = i + direction;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  function defaultDayLabelFor(type: SessionType): string {
    switch (type) {
      case "conversation":
        return "Conversation";
      case "recovery":
        return "Recovery";
      case "assessment":
        return "Measurements / screening";
      case "nutritionist":
        return "Nutritionist session";
      default:
        return "";
    }
  }

  return (
    <div className="space-y-4">
      {lastEntry ? (
        <Card className="space-y-2 border-rose/30 bg-rose/5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-ink">
              Last time{" "}
              <span className="ml-1">
                <Badge tone={LOG_ENTRY_KIND_TONE[lastEntry.kind]}>
                  {LOG_ENTRY_KIND_LABEL[lastEntry.kind]}
                </Badge>
              </span>
            </p>
            <p className="text-sm text-gray">{lastEntry.date}</p>
          </div>
          <p className="text-sm font-medium text-ink">
            {lastEntry.session ? lastEntry.session.day_label : lastEntry.activity!.type}
          </p>
          {lastEntry.session && lastEntry.session.entries.length > 0 ? (
            <ul className="space-y-0.5 text-sm text-gray">
              {lastEntry.session.entries.map((e, i) => (
                <li key={i}>
                  {e.exercise}
                  {e.sets || e.reps ? ` — ${e.sets}x${e.reps}` : ""}
                  {e.weight ? ` @ ${e.weight}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
          {lastEntry.session?.day_notes ? (
            <p className="text-sm text-ink">{lastEntry.session.day_notes}</p>
          ) : null}
          {lastEntry.activity?.notes ? (
            <p className="text-sm text-ink">{lastEntry.activity.notes}</p>
          ) : null}
          {lastEntry.session?.coach_notes || lastEntry.activity?.coach_notes ? (
            <p className="rounded-lg bg-white px-2 py-1.5 text-sm text-ink">
              <span className="font-medium">Your note: </span>
              {lastEntry.session?.coach_notes ?? lastEntry.activity?.coach_notes}
            </p>
          ) : null}
          {lastEntryReply?.emoji || lastEntryReply?.note ? (
            <p className="rounded-lg bg-white px-2 py-1.5 text-sm text-ink">
              <span className="font-medium">
                Your reply{lastEntryReply.emoji ? ` ${lastEntryReply.emoji}` : ""}:{" "}
              </span>
              {lastEntryReply.note}
            </p>
          ) : null}
          {lastEntry.session && lastEntry.session.entries.length > 0 ? (
            <Button type="button" variant="secondary" onClick={applyLastEntry}>
              Use as starting point
            </Button>
          ) : null}
        </Card>
      ) : null}

      {lastWorkout && lastWorkout.id !== lastEntry?.session?.id ? (
        <Card className="space-y-2 border-teal/30 bg-teal/5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-ink">Last actual workout</p>
            <p className="text-sm text-gray">{lastWorkout.date}</p>
          </div>
          <p className="text-sm font-medium text-ink">{lastWorkout.day_label}</p>
          {lastWorkout.entries.length > 0 ? (
            <ul className="space-y-0.5 text-sm text-gray">
              {lastWorkout.entries.map((e, i) => (
                <li key={i}>
                  {e.exercise}
                  {e.sets || e.reps ? ` — ${e.sets}x${e.reps}` : ""}
                  {e.weight ? ` @ ${e.weight}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
          {lastWorkout.entries.length > 0 ? (
            <Button type="button" variant="secondary" onClick={applyLastWorkout}>
              Use as starting point
            </Button>
          ) : null}
        </Card>
      ) : null}

      <Card className="space-y-3">
        <p className="text-sm font-medium text-ink">
          What&apos;s today&apos;s session?
        </p>
        <div className="flex flex-wrap gap-2">
          {SESSION_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSessionType(t.id);
                clearTemplate();
                if (!dayLabelTouched) {
                  setDayLabel(defaultDayLabelFor(t.id));
                }
              }}
              className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                sessionType === t.id
                  ? "bg-rose text-white"
                  : "border border-grayLt bg-white text-ink hover:border-rose/40"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {showProgramPicker ? (
          <div className="space-y-3 border-t border-grayLt pt-3">
            <div>
              <p className="mb-2 text-sm font-medium text-ink">
                Which phase&apos;s version?
              </p>
              <div className="flex flex-wrap gap-2">
                {availablePhases.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPhase(p.id);
                      clearTemplate();
                    }}
                    className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                      phase === p.id
                        ? "text-white"
                        : "border border-grayLt bg-white text-ink hover:border-rose/40"
                    }`}
                    style={phase === p.id ? { backgroundColor: p.color } : undefined}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            {daysForPhase.length > 0 ? (
              <div>
                <p className="mb-2 text-sm font-medium text-ink">
                  Start from this client&apos;s program
                </p>
                <div className="flex flex-wrap gap-2">
                  {daysForPhase.map((day) => {
                    const key = `${day.phase}-${day.dayNumber}`;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => applyDay(day)}
                        className={`rounded-xl px-3 py-1.5 text-sm font-medium transition ${
                          activeDayKey === key
                            ? "bg-rose text-white"
                            : "border border-grayLt bg-white text-ink hover:border-rose/40"
                        }`}
                      >
                        {day.label}
                      </button>
                    );
                  })}
                  {activeDayKey ? (
                    <button
                      type="button"
                      onClick={clearTemplate}
                      className="rounded-xl px-3 py-1.5 text-sm text-gray hover:text-ink"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray">
                No days built yet for this phase — add them in Programs, or
                switch to Freestyle below.
              </p>
            )}
          </div>
        ) : null}

        {sessionType === "assessment" ? (
          <div className="border-t border-grayLt pt-3">
            <Link
              href={`/coach/clients/${clientId}/log-measurement`}
              className="inline-block rounded-xl bg-rose px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              + Log a measurement
            </Link>
            <p className="mt-1 text-xs text-gray">
              For movement screening findings, use the notes field below.
            </p>
          </div>
        ) : null}
      </Card>

      <Card>
        <form action={boundLogSession} className="space-y-4">
          <input type="hidden" name="session_type" value={sessionType} />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Day label
              </label>
              <Input
                name="day_label"
                required
                placeholder="e.g. Legs & Glutes"
                value={dayLabel}
                onChange={(e) => {
                  setDayLabel(e.target.value);
                  setDayLabelTouched(true);
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Date
              </label>
              <Input name="date" type="date" required defaultValue={existingSession?.date ?? today} />
            </div>
          </div>

          {showWorkoutNameField ? (
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Name this workout{" "}
                <span className="font-normal text-gray">(optional)</span>
              </label>
              <Input
                name="workout_name"
                placeholder="e.g. Leg Day"
                value={workoutName}
                onChange={(e) => setWorkoutName(e.target.value)}
              />
              <p className="mt-1 text-xs text-gray">
                Naming it lets the client find this exact workout under
                &quot;My Workouts&quot; and repeat it on their own anytime.
                Leave it blank to log it as a normal one-off session.
              </p>
            </div>
          ) : null}

          {existingSession ? null : (
            <div className="space-y-3 rounded-xl border border-grayLt bg-cream/50 p-3">
              <p className="text-sm font-medium text-ink">
                Quick check-in{" "}
                <span className="font-normal text-gray">
                  (optional — how are they doing today?)
                </span>
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Sleep</label>
                  <Input name="checkin_sleep" placeholder="e.g. 7 hrs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Energy</label>
                  <Input name="checkin_energy" placeholder="e.g. Good" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Mood</label>
                  <Input name="checkin_mood" placeholder="e.g. Steady" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Water</label>
                  <Input name="checkin_water" placeholder="e.g. 64 oz" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">Food</label>
                  <Input name="checkin_food" placeholder="On track / off track" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Check-in notes
                </label>
                <Textarea name="checkin_notes" rows={2} />
              </div>
              <p className="text-xs text-gray">
                Fill in whatever&apos;s worth logging — this is saved as
                their check-in for today, same as one they&apos;d log
                themselves.
              </p>

              <div className="border-t border-grayLt pt-3">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Anything high-priority to flag?{" "}
                  <span className="font-normal text-gray">(optional)</span>
                </label>
                <Textarea
                  name="priority_note"
                  rows={2}
                  placeholder="An injury, something going on in their life, anything you want to see again before next time..."
                />
                <p className="mt-1 text-xs text-gray">
                  Saved to their notes, flagged so it stands out.
                </p>
              </div>
            </div>
          )}

          {showExerciseGrid ? (
            <div>
              <label className="mb-2 block text-sm font-medium text-ink">
                Exercises
              </label>
              <div className="space-y-3">
                {rows.map((row, i) => (
                  <div key={row.id} className="flex gap-2">
                    <div className="flex shrink-0 flex-col gap-0.5 pt-1">
                      <button
                        type="button"
                        onClick={() => moveRow(i, -1)}
                        disabled={i === 0}
                        aria-label="Move exercise up"
                        className="rounded border border-grayLt bg-white px-1.5 text-xs leading-tight text-gray hover:text-ink disabled:opacity-30"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        onClick={() => moveRow(i, 1)}
                        disabled={i === rows.length - 1}
                        aria-label="Move exercise down"
                        className="rounded border border-grayLt bg-white px-1.5 text-xs leading-tight text-gray hover:text-ink disabled:opacity-30"
                      >
                        ▼
                      </button>
                    </div>
                    <div className="flex-1 space-y-1">
                      <div className="grid grid-cols-12 gap-2">
                        <ExerciseAutocomplete
                          value={row.exercise}
                          exercises={exerciseLibrary}
                          placeholder="Exercise"
                          className="col-span-5"
                          onChangeText={(text) => updateRow(i, "exercise", text)}
                          onSelect={(ex) => selectExerciseForRow(i, ex)}
                        />
                        <input type="hidden" name="exercise_id" value={row.exerciseId ?? ""} />
                        <Input
                          name="sets"
                          placeholder="Sets"
                          className="col-span-2"
                          value={row.sets}
                          onChange={(e) => updateRow(i, "sets", e.target.value)}
                        />
                        <Input
                          name="reps"
                          placeholder="Reps"
                          className="col-span-2"
                          value={row.reps}
                          onChange={(e) => updateRow(i, "reps", e.target.value)}
                        />
                        <div className="col-span-3">
                          <WeightInput
                            key={row.id}
                            name="weight"
                            placeholder="Weight"
                            defaultValue={row.weight}
                          />
                        </div>
                      </div>
                      <Input
                        name="exercise_notes"
                        placeholder="Notes on this movement -- form cue, how it felt, a swap..."
                        value={row.notes}
                        onChange={(e) => updateRow(i, "notes", e.target.value)}
                      />
                      <input
                        type="hidden"
                        name="existing_media_path"
                        value={row.existingMediaPath ?? ""}
                      />
                      <input
                        type="file"
                        name="file"
                        accept="image/*,video/*"
                        className="block w-full text-xs text-gray file:mr-3 file:rounded-lg file:border-0 file:bg-rose/10 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-rose"
                      />
                      {row.existingMediaPath ? (
                        <p className="text-xs text-gray">
                          Has a photo/video attached — choose a file above only
                          if you want to replace it.
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-1 text-xs text-gray">
                Leave a row blank to skip it. Attach a photo or video of
                their form if it&apos;s worth keeping.
              </p>
            </div>
          ) : null}

          {sessionType === "freestyle" && programDayOptions.length > 0 ? (
            <div className="space-y-2 rounded-xl border border-grayLt bg-cream/50 p-3">
              <Checkbox
                name="_add_to_program_ui"
                label="Add this to their program"
                checked={addToProgram}
                onChange={(e) => setAddToProgram(e.target.checked)}
              />
              {addToProgram ? (
                <>
                  <Select
                    name="add_to_program_day_id"
                    value={addToProgramDayId}
                    onChange={(e) => setAddToProgramDayId(e.target.value)}
                    required
                  >
                    <option value="">— Pick a day —</option>
                    {programDayOptions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {PHASES.find((p) => p.id === d.phase)?.name ?? `Phase ${d.phase}`} ·{" "}
                        {d.label}
                      </option>
                    ))}
                  </Select>
                  <p className="text-xs text-gray">
                    These exercises become that day&apos;s plan for this
                    client only — nobody else on their program gets
                    changed, and whatever was there before is replaced.
                  </p>
                </>
              ) : null}
            </div>
          ) : null}

          {hasDivergedFromProgramDay && activeProgramDay ? (
            <div className="space-y-2 rounded-xl border border-gold/40 bg-gold/5 p-3">
              <input type="hidden" name="permanent_program_day_id" value={activeProgramDay.id} />
              <Checkbox
                name="make_permanent"
                label={`Make this the new permanent version of ${activeProgramDay.label} (${
                  PHASES.find((p) => p.id === activeProgramDay.phase)?.name ??
                  `Phase ${activeProgramDay.phase}`
                }) for this client?`}
                checked={makePermanent}
                onChange={(e) => setMakePermanent(e.target.checked)}
              />
              <p className="text-xs text-gray">
                This differs from what&apos;s currently in their program for
                this day. Leave unchecked and it just logs as today&apos;s
                session — their program stays as-is.
              </p>
            </div>
          ) : null}

          {showRecoveryField ? (
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                What did you do?
              </label>
              <Textarea
                name="exercise"
                rows={2}
                placeholder="Foam rolling, assisted stretching, Theragun..."
                value={recoveryDescription}
                onChange={(e) => setRecoveryDescription(e.target.value)}
              />
            </div>
          ) : null}

          {showNutritionFields ? (
            <div className="space-y-3 rounded-xl border border-grayLt bg-cream/50 p-3">
              {NUTRITION_SESSION_FIELDS.map((f) => (
                <div key={f.key}>
                  <label className="mb-1 block text-sm font-medium text-ink">
                    {f.label}
                  </label>
                  <Textarea
                    name={`nutrition_${f.key}`}
                    rows={2}
                    placeholder={f.placeholder}
                    defaultValue={existingSession?.nutrition_details?.[f.key] ?? ""}
                  />
                </div>
              ))}
            </div>
          ) : null}

          {sessionType !== "conversation" && sessionType !== "nutritionist" ? (
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Rating (1–5){" "}
                <span className="font-normal text-gray">(optional)</span>
              </label>
              <Input
                name="rating"
                type="number"
                min="1"
                max="5"
                defaultValue={existingSession?.rating ?? ""}
              />
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              {showNutritionFields ? (
                <>
                  Additional notes{" "}
                  <span className="font-normal text-gray">(optional)</span>
                </>
              ) : (
                NOTES_LABEL[sessionType]
              )}
            </label>
            <Textarea name="day_notes" rows={3} defaultValue={existingSession?.day_notes ?? ""} />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Payment{" "}
              <span className="font-normal text-gray">(optional)</span>
            </label>
            <Select
              name="payment_status"
              value={paymentStatus}
              onChange={(e) =>
                setPaymentStatus(e.target.value as "" | "paid" | "unpaid" | "waived")
              }
            >
              <option value="">— Not recorded —</option>
              <option value="paid">Paid this session</option>
              <option value="unpaid">Not paid this session</option>
              <option value="waived">Waived (free session)</option>
            </Select>
            {paymentStatus === "paid" ? (
              <div className="mt-2 max-w-[10rem]">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Amount paid
                </label>
                <Input
                  name="payment_amount"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  defaultValue={
                    existingSession?.payment_amount ?? sessionRate ?? ""
                  }
                />
                <p className="mt-1 text-xs text-gray">
                  Counts toward Finances income for this date.
                </p>
              </div>
            ) : null}
          </div>

          {showCompPackagePicker && activeCompPackage ? (
            <div>
              <input type="hidden" name="comp_package_id" value={activeCompPackage.id} />
              <label className="mb-1 block text-sm font-medium text-ink">
                Comp package — {activeCompPackage.label}
              </label>
              <Select name="comp_package_use" defaultValue="">
                <option value="">Not part of the package</option>
                {compRemaining > 0 ? (
                  <option value="comp">
                    Comp session (waived) — {compRemaining} of{" "}
                    {activeCompPackage.comp_sessions_total} remaining
                  </option>
                ) : null}
                {discountRemaining > 0 ? (
                  <option value="discount">
                    Discount session (${Number(activeCompPackage.discount_rate).toFixed(2)}) —{" "}
                    {discountRemaining} of {activeCompPackage.discount_sessions_total} remaining
                  </option>
                ) : null}
              </Select>
              <p className="mt-1 text-xs text-gray">
                Picking a comp session logs it as waived automatically,
                whatever the Payment field above says.
              </p>
            </div>
          ) : null}

          <div>
            <p className="mb-1 text-sm font-medium text-ink">
              Body map{" "}
              <span className="font-normal text-gray">(optional)</span>
            </p>
            <BodyMapInput name="body_map" defaultValue={existingSession?.body_map} />
          </div>

          <Checkbox
            name="coached"
            label="This was a session I ran"
            defaultChecked={existingSession ? existingSession.coached : true}
          />
          <p className="-mt-2 text-xs text-gray">
            Uncheck this if you&apos;re recording something they did on
            their own instead — it&apos;ll show as a solo workout, not a
            coached session.
          </p>

          <Button type="submit">{existingSession ? "Save changes" : "Save session"}</Button>
        </form>
      </Card>

      {existingSession ? null : (
      <>
      <Card className="space-y-2">
        <p className="text-sm font-medium text-ink">Add a habit for them</p>
        <p className="text-xs text-gray">
          Something you want them tracking on their own between now and next
          time — shows up right away in their tracker.
        </p>
        <form
          action={async (formData: FormData) => {
            await boundAddHabit(String(formData.get("name") ?? ""));
            setHabitName("");
          }}
          className="flex gap-2"
        >
          <Input
            name="name"
            placeholder="e.g. Stretch hip flexors daily"
            value={habitName}
            onChange={(e) => setHabitName(e.target.value)}
          />
          <Button type="submit" variant="secondary">
            Add
          </Button>
        </form>
      </Card>

      <Card className="space-y-2">
        <p className="text-sm font-medium text-ink">Add a milestone</p>
        <p className="text-xs text-gray">
          Something worth marking as a goal, based on what came up just now.
        </p>
        <form
          action={async (formData: FormData) => {
            await boundAddMilestone(formData);
            setMilestoneTitle("");
          }}
          className="space-y-2"
        >
          <Input
            name="title"
            placeholder="e.g. First unassisted pull-up"
            value={milestoneTitle}
            onChange={(e) => setMilestoneTitle(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2">
            <Input name="target_date" type="date" />
            <Button type="submit" variant="secondary">
              Add milestone
            </Button>
          </div>
        </form>
      </Card>
      </>
      )}
    </div>
  );
}
