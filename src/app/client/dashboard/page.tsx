import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getMyClient } from "@/lib/current-client";
import {
  respondToCounteredRequest,
  cancelMySession,
  cycleHabitLog,
  logHabitQuantity,
} from "@/app/client/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { hoursUntilOccurrence, LATE_CANCEL_NOTICE_HOURS } from "@/lib/cancellation";
import {
  Badge,
  Button,
  Card,
  Collapsible,
  EmptyState,
  Heart,
  Input,
  MultiProgressRing,
  PhaseBanner,
  ProgressRing,
} from "@/components/ui";
import { PaymentMethods } from "@/components/payment-methods";
import { gbtcCoverage } from "@/lib/payment-status";
import { getCurrentPhase, weekInPhase } from "@/lib/phase";
import { formatScheduleForClient, nextSessionForClient } from "@/lib/schedule";
import { toDateString, nowInBusinessTz } from "@/lib/timezone";
import { makeT } from "@/lib/i18n";
import { THEME_SWATCHES, isClientTheme } from "@/lib/theme";
import { isHabitDueOn, quantityMeetsTarget, referenceDateForHabit } from "@/lib/habits";
import type {
  BusinessSettings,
  ClientDocumentAcknowledgment,
  ClientDocumentAssignment,
  ClientHabit,
  ClientHabitLog,
  ClientMilestone,
  ClientMinorConsent,
  ClientSchedule,
  LegalDocument,
  Payment,
  SessionOccurrence,
  SessionRequest,
  TrainingSession,
} from "@/lib/types";

export default async function ClientDashboard() {
  const me = await getMyClient();

  if (!me) {
    return (
      <EmptyState
        title="No profile linked yet"
        body="Your coach hasn't linked your login to a client profile yet. Check back soon, or reach out."
      />
    );
  }

  const t = makeT(me.language);
  const supabase = await createClient();

  const today = toDateString(nowInBusinessTz());
  const yesterday = toDateString(new Date(nowInBusinessTz().getTime() - 86400000));
  const weekStartDate = new Date(`${today}T00:00:00Z`);
  weekStartDate.setUTCDate(weekStartDate.getUTCDate() - weekStartDate.getUTCDay());
  const weekStart = toDateString(weekStartDate);
  const weekEndDate = new Date(weekStartDate);
  weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 6);
  const weekEnd = toDateString(weekEndDate);

  const [
    { data: sessions },
    { data: requests },
    currentPhase,
    { data: schedules },
    { data: occurrences },
    { data: payments },
    { data: documents },
    { data: acks },
    { data: weekSessions },
    { data: weekActivities },
    { data: todaysNutrition },
    { data: habits },
    { data: recentHabitLogs },
  ] = await Promise.all([
    supabase
      .from("sessions")
      // coach_notes is deliberately excluded -- coach's-eyes-only.
      .select(
        "id, client_id, day_label, date, entries, rating, day_notes, logged_by, session_type, body_map, payment_status, coached, created_at"
      )
      .eq("client_id", me.id)
      .order("date", { ascending: false })
      .limit(5) as unknown as Promise<{ data: TrainingSession[] | null }>,
    supabase
      .from("requests")
      .select("*")
      .eq("client_id", me.id)
      .in("status", ["pending", "countered"])
      // Expressing interest in a class/workshop isn't a time-slot request
      // awaiting confirmation -- it shouldn't trigger this banner.
      .neq("request_type", "class_interest") as unknown as Promise<{
      data: SessionRequest[] | null;
    }>,
    getCurrentPhase(supabase, me.id),
    supabase
      .from("client_schedules")
      .select("*")
      .eq("client_id", me.id)
      .eq("active", true) as unknown as Promise<{ data: ClientSchedule[] | null }>,
    supabase
      .from("session_occurrences")
      .select("*")
      .eq("client_id", me.id) as unknown as Promise<{ data: SessionOccurrence[] | null }>,
    supabase
      .from("payments")
      .select("*")
      .eq("client_id", me.id)
      .is("paid_on", null)
      .is("waived_on", null)
      .order("due_date", { ascending: true }) as unknown as Promise<{
      data: Payment[] | null;
    }>,
    supabase.from("legal_documents").select("*") as unknown as Promise<{
      data: LegalDocument[] | null;
    }>,
    supabase
      .from("client_document_acknowledgments")
      .select("*")
      .eq("client_id", me.id) as unknown as Promise<{
      data: ClientDocumentAcknowledgment[] | null;
    }>,
    supabase
      .from("sessions")
      .select("coached")
      .eq("client_id", me.id)
      .gte("date", weekStart)
      .lte("date", weekEnd),
    supabase
      .from("activities")
      .select("id")
      .eq("client_id", me.id)
      .gte("date", weekStart)
      .lte("date", weekEnd),
    supabase
      .from("client_nutrition_logs")
      .select("id")
      .eq("client_id", me.id)
      .eq("log_date", today) as unknown as Promise<{ data: { id: string }[] | null }>,
    supabase
      .from("client_habits")
      .select("*")
      .eq("client_id", me.id)
      .eq("active", true) as unknown as Promise<{ data: ClientHabit[] | null }>,
    // Yesterday's row is needed alongside today's so an 'evening' habit
    // (see referenceDateForHabit) can be checked against last night's log,
    // not a night that hasn't happened yet.
    supabase
      .from("client_habit_logs")
      .select("*")
      .eq("client_id", me.id)
      .gte("log_date", yesterday)
      .lte("log_date", today) as unknown as Promise<{ data: ClientHabitLog[] | null }>,
  ]);

  const { data: businessSettings } = (await supabase
    .from("business_settings")
    .select("*")
    .eq("id", true)
    .maybeSingle()) as { data: BusinessSettings | null };

  const [{ data: docAssignments }, { data: minorConsent }] = await Promise.all([
    supabase
      .from("client_document_assignments")
      .select("*")
      .eq("client_id", me.id) as unknown as Promise<{
      data: ClientDocumentAssignment[] | null;
    }>,
    supabase
      .from("client_minor_consent")
      .select("*")
      .eq("client_id", me.id)
      .maybeSingle() as unknown as Promise<{ data: ClientMinorConsent | null }>,
  ]);

  // On hold means nothing's really scheduled -- the "Your spot is on hold"
  // card above says so; showing an actionable "Next session" card too would
  // contradict it.
  const nextSession = me.hold_started_at
    ? null
    : nextSessionForClient(schedules ?? [], occurrences ?? []);
  const nextSessionHours =
    nextSession?.timeOfDay
      ? hoursUntilOccurrence(nextSession.date, nextSession.timeOfDay)
      : null;
  const nextSessionWouldBeLate =
    nextSessionHours !== null && nextSessionHours < LATE_CANCEL_NOTICE_HOURS;
  const nextDue = payments?.[0] ?? null;
  const hasUnpaidLateFee = (payments ?? []).some(
    (p) => p.kind === "late_cancellation_fee"
  );
  // Late cancellation fees get their own dedicated "sessions paused" card
  // below regardless of due date, so they're excluded here to avoid
  // saying the same thing twice.
  const overduePayment =
    nextDue && nextDue.kind !== "late_cancellation_fee" && nextDue.due_date < today
      ? nextDue
      : null;

  const assignedDocIds = new Set((docAssignments ?? []).map((a) => a.document_id));
  const ackedKeys = new Set(
    (acks ?? []).map((a) => `${a.document_id}:${a.document_version}`)
  );
  const visibleDocuments = (documents ?? []).filter(
    (d) =>
      d.key !== "minor_consent" && (d.assigned_to_all || assignedDocIds.has(d.id))
  );
  const minorConsentDoc = (documents ?? []).find((d) => d.key === "minor_consent");
  const minorConsentPending =
    !!minorConsentDoc &&
    assignedDocIds.has(minorConsentDoc.id) &&
    !minorConsent?.signed_at;
  const unacknowledgedCount =
    visibleDocuments.filter((d) => !ackedKeys.has(`${d.id}:${d.version}`)).length +
    (minorConsentPending ? 1 : 0);

  const { data: milestones } = (await supabase
    .from("client_milestones")
    .select("*")
    .eq("client_id", me.id)) as { data: ClientMilestone[] | null };

  const fourteenDaysAgo = new Date();
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
  const recentlyAchieved = (milestones ?? [])
    .filter((m) => m.achieved_at && new Date(m.achieved_at) >= fourteenDaysAgo)
    .sort((a, b) => (b.achieved_at ?? "").localeCompare(a.achieved_at ?? ""));

  // One weekly movement ring instead of two separate ones -- in-person
  // sessions, solo workouts, a cancellation (no reschedule), and other
  // logged activity each get their own slice, filled in that priority
  // order against a single weekly goal (in-person goal + solo goal) so
  // the ring never overflows past 100%: in-person counts first, then
  // solo, then a cancellation "spends" the slot it would have occupied,
  // and any other activity fills whatever room is left as a bonus. A
  // session that got rescheduled (not just cancelled) doesn't count
  // against the goal at all -- its slot moved, it didn't disappear.
  const accentHex = THEME_SWATCHES[isClientTheme(me.theme) ? me.theme : "rose"].hex;
  const weeklyInPersonGoal =
    me.weekly_inperson_goal ?? (schedules ?? []).length;
  const inPersonCount = (weekSessions ?? []).filter((s) => s.coached).length;
  const soloCount = (weekSessions ?? []).filter((s) => !s.coached).length;
  // Unlike in-person (which falls back to their standing schedule count),
  // there's no equivalent default for solo -- a client with no explicit
  // solo goal set used to fall back to 0, which gives solo zero room in
  // the ring no matter how much they actually logged, so a solo workout
  // could be done and still never show up at all. Falling back to
  // whatever they actually did keeps it visible by default; an explicit
  // goal she does set still works exactly as before (a real cap/target).
  const weeklySoloGoal = me.weekly_solo_goal ?? soloCount;
  const weeklyGoalTotal = weeklyInPersonGoal + weeklySoloGoal;
  const cancelledCount = (occurrences ?? []).filter(
    (o) =>
      o.occurrence_date >= weekStart &&
      o.occurrence_date <= weekEnd &&
      (o.status === "cancelled" || o.status === "late_cancelled")
  ).length;
  const otherActivityCount = (weekActivities ?? []).length;

  let remaining = weeklyGoalTotal;
  const inPersonFilled = Math.min(inPersonCount, remaining);
  remaining -= inPersonFilled;
  const soloFilled = Math.min(soloCount, remaining);
  remaining -= soloFilled;
  const cancelledFilled = Math.min(cancelledCount, remaining);
  remaining -= cancelledFilled;
  const activityFilled = Math.min(otherActivityCount, remaining);

  const pct = (n: number) => (weeklyGoalTotal > 0 ? (n / weeklyGoalTotal) * 100 : 0);
  const movementSegments = [
    { percent: pct(inPersonFilled), color: accentHex, name: t("In-person"), count: inPersonCount },
    { percent: pct(soloFilled), color: "#4A9A9A", name: t("Solo"), count: soloCount },
    { percent: pct(cancelledFilled), color: "#E75480", name: t("Cancelled"), count: cancelledCount },
    { percent: pct(activityFilled), color: "#C9A96E", name: t("Activity"), count: otherActivityCount },
  ];
  const movementFilled = inPersonFilled + soloFilled + cancelledFilled + activityFilled;

  const nutritionGoal = me.nutrition_goal ?? 3;
  const nutritionCount = (todaysNutrition ?? []).length;
  const nutritionOverflow = Math.max(0, nutritionCount - nutritionGoal);
  const nutritionRing = {
    percent: nutritionGoal > 0 ? (Math.min(nutritionCount, nutritionGoal) / nutritionGoal) * 100 : 0,
    overflowPercent:
      nutritionOverflow > 0 && nutritionGoal > 0
        ? (Math.min(nutritionOverflow, nutritionGoal) / nutritionGoal) * 100
        : undefined,
    label: `${nutritionCount}/${nutritionGoal}`,
    sublabel:
      nutritionOverflow > 0
        ? t(nutritionOverflow > 1 ? "+{n} snacks today" : "+{n} snack today", {
            n: nutritionOverflow,
          })
        : t("meals today"),
  };

  const weekCycleLine = currentPhase
    ? t("Week {week} of this phase · Cycle {cycle}", {
        week: weekInPhase(currentPhase.started_on),
        cycle: currentPhase.cycle_number,
      })
    : undefined;

  // "Today's assignments" banner -- pulls today's habit(s), workout day, and
  // nutrition task into one spot instead of requiring a trip to each tab.
  // An 'evening' habit's reference date is shifted back to yesterday (see
  // referenceDateForHabit) -- checking in the next morning should prompt
  // about last night, not a night that hasn't happened yet.
  const habitLogByKey = new Map(
    (recentHabitLogs ?? []).map((l) => [`${l.habit_id}:${l.log_date}`, l])
  );
  const habitsToday = (habits ?? [])
    .map((h) => ({ habit: h, refDate: referenceDateForHabit(h, today, yesterday) }))
    .filter(({ habit, refDate }) => isHabitDueOn(habit, refDate))
    .map(({ habit, refDate }) => {
      const log = habitLogByKey.get(`${habit.id}:${refDate}`);
      const done = habit.tracking_type === "quantity"
        ? quantityMeetsTarget(log?.value, habit)
        : (log?.level ?? 0) >= 1;
      return { habit, refDate, log, done };
    });
  const todaysOccurrence = (occurrences ?? []).find((o) => o.occurrence_date === today);
  const workoutDueToday = !me.hold_started_at && nextSession?.date === today;
  const workoutLoggedToday = todaysOccurrence?.status === "completed";
  const nutritionDoneToday = nutritionGoal > 0 && nutritionCount >= nutritionGoal;
  const allAssignmentsDone =
    habitsToday.every((h) => h.done) &&
    (!workoutDueToday || workoutLoggedToday) &&
    (nutritionGoal <= 0 || nutritionDoneToday);
  const hasAnyAssignment = habitsToday.length > 0 || workoutDueToday || nutritionGoal > 0;

  return (
    <div className="space-y-6">
      <Link href="/client/profile">
        <PhaseBanner
          phase={currentPhase?.phase ?? "n/a"}
          title={t("Hey, {name}", { name: me.name.split(" ")[0] })}
          subtitle={weekCycleLine}
          locale={me.language}
        />
      </Link>

      {hasAnyAssignment ? (
        <Card className="space-y-3">
          <p className="text-sm font-medium text-gray">
            <Heart className="mr-1" />
            {t("Today's assignments")}
          </p>

          {allAssignmentsDone ? (
            <p className="text-sm text-teal">{t("✓ All caught up for today — nice work.")}</p>
          ) : (
            <div className="space-y-2">
              {workoutDueToday ? (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-ink">
                    {t("Workout day")}
                    {nextSession?.label ? ` · ${nextSession.label}` : ""}
                  </p>
                  {workoutLoggedToday ? (
                    <Badge tone="teal">{t("✓ Logged")}</Badge>
                  ) : (
                    <Link
                      href="/client/program"
                      className="text-sm font-medium text-rose hover:underline"
                    >
                      {t("View today →")}
                    </Link>
                  )}
                </div>
              ) : null}

              {nutritionGoal > 0 ? (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm text-ink">{t("Nutrition")}</p>
                  {nutritionDoneToday ? (
                    <Badge tone="teal">{t("✓ {count}/{goal} logged", { count: nutritionCount, goal: nutritionGoal })}</Badge>
                  ) : (
                    <Link
                      href="/client/nutrition"
                      className="text-sm font-medium text-rose hover:underline"
                    >
                      {t("{count}/{goal} — log a meal →", { count: nutritionCount, goal: nutritionGoal })}
                    </Link>
                  )}
                </div>
              ) : null}

              {habitsToday.map(({ habit, refDate, log, done }) => (
                <div key={habit.id} className="flex items-center justify-between gap-2">
                  <p className="text-sm text-ink">
                    {habit.name}
                    {refDate !== today ? (
                      <span className="ml-1 text-xs text-gray">{t("(last night)")}</span>
                    ) : null}
                  </p>
                  {done ? (
                    <Badge tone="teal">{t("✓ Done")}</Badge>
                  ) : habit.tracking_type === "quantity" ? (
                    <form
                      action={async (formData: FormData) => {
                        "use server";
                        const raw = String(formData.get("value") ?? "").trim();
                        await logHabitQuantity(habit.id, refDate, raw ? Number(raw) : null);
                      }}
                      className="flex items-center gap-1"
                    >
                      <Input
                        type="number"
                        step="any"
                        name="value"
                        defaultValue={log?.value ?? ""}
                        placeholder={habit.target_unit ?? t("value")}
                        className="w-16 py-1"
                      />
                      <Button type="submit" variant="secondary" className="px-2 py-1 text-xs">
                        {t("Log")}
                      </Button>
                    </form>
                  ) : (
                    <form
                      action={async () => {
                        "use server";
                        await cycleHabitLog(habit.id, refDate);
                      }}
                    >
                      <Button type="submit" variant="secondary" className="px-2 py-1 text-xs">
                        {t("Mark done")}
                      </Button>
                    </form>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : null}

      {recentlyAchieved.length > 0 ? (
        <Card className="border-gold/40 bg-gold/5">
          <p className="font-medium text-ink">
            🎉 {t(recentlyAchieved.length > 1 ? "You hit milestones!" : "You hit a milestone!")}
          </p>
          <ul className="mt-1 text-sm text-ink">
            {recentlyAchieved.map((m) => (
              <li key={m.id}>{m.title}</li>
            ))}
          </ul>
          <Link
            href="/client/milestones"
            className="mt-2 inline-block text-sm text-rose hover:underline"
          >
            {t("View your milestones →")}
          </Link>
        </Card>
      ) : null}

      {unacknowledgedCount > 0 || overduePayment ? (
        <Card className="space-y-3 border-gold/50 bg-gold/5">
          <p className="text-sm font-medium text-ink">
            <Heart className="mr-1" />
            {t("Needs your review")}
          </p>
          {unacknowledgedCount > 0 ? (
            <div className="flex items-center justify-between">
              <p className="text-sm text-ink">
                {t(unacknowledgedCount > 1 ? "{count} documents to review" : "{count} document to review", {
                  count: unacknowledgedCount,
                })}
              </p>
              <Link
                href="/client/documents"
                className="text-sm font-medium text-rose hover:underline"
              >
                {t("Review →")}
              </Link>
            </div>
          ) : null}
          {overduePayment ? (
            <div
              className={
                unacknowledgedCount > 0 ? "space-y-2 border-t border-gold/30 pt-3" : "space-y-2"
              }
            >
              <p className="text-sm text-ink">
                <strong>
                  {t("{amount} overdue", {
                    amount: `$${Number(overduePayment.amount).toFixed(2)}`,
                  })}
                </strong>{" "}
                {t("since {date} — training is on hold until it's paid.", {
                  date: overduePayment.due_date,
                })}
              </p>
              <PaymentMethods settings={businessSettings} />
            </div>
          ) : null}
        </Card>
      ) : null}

      {me.hold_started_at ? (
        <Card className="space-y-1 border-gold/40 bg-gold/5">
          <p className="font-medium text-ink">{t("Your spot is on hold")}</p>
          <p className="text-sm text-gray">
            {t(
              "You're not currently scheduled for sessions — the weekly $10 retainer keeps your app access and reserves your spot for whenever you're ready to come back. Reach out to Mickey when you want to resume."
            )}
          </p>
        </Card>
      ) : null}

      {hasUnpaidLateFee ? (
        <Card className="space-y-1 border-pink/40 bg-pink/5">
          <p className="font-medium text-pink">{t("Sessions paused")}</p>
          <p className="text-sm text-ink">
            {t(
              "A late cancellation fee is outstanding — your upcoming sessions are paused until it's paid. Send it using one of the methods below, then your schedule picks back up right away."
            )}
          </p>
          <PaymentMethods settings={businessSettings} />
        </Card>
      ) : nextSession ? (
        <Card>
          <p className="text-sm font-medium text-gray">{t("Next session")}</p>
          <p className="mt-1 text-lg font-semibold text-ink">
            {nextSession.timeOfDay
              ? formatScheduleForClient(
                  nextSession.date,
                  nextSession.timeOfDay,
                  me.timezone,
                  nextSession.cadence
                )
              : nextSession.date}
            {nextSession.label ? ` · ${nextSession.label}` : ""}
          </p>
          {nextSession.isVideoSession ? (
            businessSettings?.google_meet_link ? (
              <a
                href={businessSettings.google_meet_link}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block rounded-xl bg-rose px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                {t("Join video call →")}
              </a>
            ) : (
              <p className="mt-1 text-sm text-gray">
                {t("This is a video session — Mickey will share the call link.")}
              </p>
            )
          ) : null}

          {nextSessionWouldBeLate ? (
            <p className="mt-2 text-xs text-pink">
              {t("Cancelling now is under {hours} hours notice — this will count as a late cancellation.", {
                hours: LATE_CANCEL_NOTICE_HOURS,
              })}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <form
              action={async () => {
                "use server";
                await cancelMySession(
                  nextSession.scheduleId,
                  nextSession.date,
                  nextSession.timeOfDay
                );
              }}
            >
              <ConfirmButton
                variant="danger"
                confirmText={
                  nextSessionWouldBeLate
                    ? t(
                        "Cancelling now is under {hours} hours notice and will count as a late cancellation. Cancel anyway?",
                        { hours: LATE_CANCEL_NOTICE_HOURS }
                      )
                    : t("Cancel this session? This can't be undone.")
                }
              >
                {t("Cancel")}
              </ConfirmButton>
            </form>
            <Link href={`/client/request?reschedule_from=${nextSession.date}`}>
              <Button type="button" variant="secondary">
                {t("Request reschedule")}
              </Button>
            </Link>
            <Link
              href="/client/schedule"
              className="text-sm text-rose hover:underline"
            >
              {t("View your schedule →")}
            </Link>
          </div>
        </Card>
      ) : me.session_mode === "virtual" ? (
        <Card>
          <p className="text-sm font-medium text-gray">{t("Program")}</p>
          <p className="mt-1 text-lg font-semibold text-ink">
            {me.program_last_updated_at
              ? t("Last updated {date}", { date: me.program_last_updated_at.slice(0, 10) })
              : t("Not updated yet")}
          </p>
          <p className="mt-1 text-sm text-gray">
            {t("No session booked right now — Mickey updates your program directly on her own cadence.")}
            {me.video_sessions_enabled
              ? " " + t("Want a video session or a check-in call? Book one above.")
              : " " + t("Need dedicated time to talk something through? Book a check-in call above.")}
          </p>
          <Link
            href="/client/program"
            className="mt-2 inline-block text-sm text-rose hover:underline"
          >
            {t("View your program →")}
          </Link>
        </Card>
      ) : null}

      {nextDue && nextDue.kind !== "late_cancellation_fee" && nextDue.due_date >= today ? (
        <Card>
          <p className="text-sm font-medium text-gray">{t("Payment due")}</p>
          <p className="mt-1 text-lg font-semibold text-ink">
            ${Number(nextDue.amount).toFixed(2)}
            <span className="text-base font-normal text-gray">
              {" "}
              — {t("{description}, due {date}", {
                description: nextDue.description,
                date: nextDue.due_date,
              })}
            </span>
          </p>
          <PaymentMethods settings={businessSettings} />
        </Card>
      ) : null}

      <Card>
        <p className="mb-3 text-sm font-medium text-gray">{t("Your goals")}</p>
        <div className="flex items-center justify-around">
          <MultiProgressRing
            segments={movementSegments}
            label={`${movementFilled}/${weeklyGoalTotal}`}
            sublabel={t("Movement this week")}
          />
          <ProgressRing
            percent={nutritionRing.percent}
            overflowPercent={nutritionRing.overflowPercent}
            label={nutritionRing.label}
            sublabel={nutritionRing.sublabel}
            color="#2FA6A6"
          />
        </div>
      </Card>

      {(requests?.length ?? 0) > 0 ? (
        <Card>
          <p className="text-sm font-medium text-gray">
            <Heart className="mr-1" />
            {t("Pending requests")}
          </p>
          <div className="mt-2 space-y-3">
            {requests!.map((r) =>
              r.status === "countered" ? (
                <div key={r.id} className="rounded-xl bg-purple/10 p-3">
                  <p className="text-sm text-ink">
                    {t("Mickey proposed a different time:")}{" "}
                    <strong>
                      {r.countered_date}
                      {r.countered_time ? ` ${t("at {time}", { time: r.countered_time })}` : ""}
                    </strong>{" "}
                    <span className="text-gray">
                      {t("(you asked for {date}{time})", {
                        date: r.preferred_date,
                        time: r.preferred_time ? ` ${t("at {time}", { time: r.preferred_time })}` : "",
                      })}
                    </span>
                  </p>
                  <div className="mt-2 flex gap-2">
                    <form
                      action={async () => {
                        "use server";
                        await respondToCounteredRequest(r.id, "accept");
                      }}
                    >
                      <Button type="submit">{t("Works for me")}</Button>
                    </form>
                    <form
                      action={async () => {
                        "use server";
                        await respondToCounteredRequest(r.id, "decline");
                      }}
                    >
                      <Button type="submit" variant="secondary">
                        {t("Doesn't work")}
                      </Button>
                    </form>
                  </div>
                </div>
              ) : (
                <div key={r.id} className="flex items-center justify-between">
                  <p className="text-sm text-ink">
                    {r.request_type === "checkin_call" ? `${t("Check-in call")} — ` : ""}
                    {r.preferred_date}
                    {r.preferred_time ? ` ${t("at {time}", { time: r.preferred_time })}` : ""}
                  </p>
                  <Badge tone="gold">{t("pending")}</Badge>
                </div>
              )
            )}
          </div>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <ActionTile
          href="/client/program"
          label={t("My program")}
          description={t("This week's exercises & cues")}
        />
        <ActionTile
          href="/client/my-workouts"
          label={t("My Workouts")}
          description={t("Repeat a freestyle workout")}
        />
        <ActionTile
          href="/client/schedule"
          label={t("My schedule")}
          description={t("View & manage your sessions")}
        />
        <ActionTile
          href="/client/nutrition"
          label={t("Nutrition")}
          description={
            me.calorie_goal_enabled && me.daily_calorie_goal
              ? t("Goal: {n} cal/day", { n: me.daily_calorie_goal })
              : t("Log meals, hunger & fullness")
          }
        />
        <ActionTile href="/client/habits" label={t("Habits")} description={t("Track your daily habits")} />
        {me.symptom_tracker_enabled ? (
          <ActionTile
            href="/client/symptoms"
            label={t("Symptom log")}
            description={t("Track how you're feeling")}
          />
        ) : null}
        <ActionTile
          href="/client/progress"
          label={t("My progress")}
          description={t("Photos, measurements & trends")}
        />
        <ActionTile
          href="/client/community"
          label={t("Community")}
          description={t("See what the group's up to")}
        />
      </div>

      <Collapsible label={t("More")} labelClassName="text-sm font-medium text-gray">
        <div className="rounded-xl border border-grayLt bg-white px-4">
          <MoreLink href="/client/checkin" label={t("Log a daily check-in")} />
          <MoreLink href="/client/recipes" label={t("My recipes")} />
          <MoreLink href="/client/milestones" label={t("Milestones")} />
          <MoreLink href="/client/guide" label={t("Wellness guide")} />
          <MoreLink
            href="/client/documents"
            label={t("Documents")}
            badge={unacknowledgedCount > 0 ? t("{n} new", { n: unacknowledgedCount }) : undefined}
          />
          <MoreLink href="/client/plan" label={t("Payment plan")} />
          <MoreLink href="/client/payment-history" label={t("Payment history")} />
          <MoreLink href="/client/checkin-call" label={t("Book a check-in call")} />
          {me.video_sessions_enabled ? (
            <MoreLink href="/client/video-session" label={t("Book a video session")} />
          ) : null}
        </div>
      </Collapsible>

      <div>
        <p className="mb-2 text-sm font-medium text-gray">{t("Recent sessions")}</p>
        {!sessions || sessions.length === 0 ? (
          <EmptyState
            title={t("No sessions yet")}
            body={t("Once your coach logs a session, it'll show up here.")}
          />
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => {
              const coverage = gbtcCoverage(me, s);
              return (
                <Card key={s.id}>
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-ink">{s.day_label}</p>
                    <p className="text-sm text-gray">{s.date}</p>
                  </div>
                  {s.rating ? (
                    <p className="mt-1 text-sm text-gray">
                      {t("Rating: {n}/5", { n: s.rating })}
                    </p>
                  ) : null}
                  {coverage.covered ? (
                    <p className="mt-1 text-sm text-gold">
                      {coverage.value
                        ? t("💛 ${amount} value — covered through Give Back To Community", {
                            amount: coverage.value.toFixed(2),
                          })
                        : t("💛 Covered through Give Back To Community")}
                    </p>
                  ) : null}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {me.pro_bono ? (
        <p className="pt-2 text-center text-xs text-gray">
          <Link href="/client/tip" className="hover:text-ink hover:underline">
            {t("Want to support the work?")}
          </Link>
        </p>
      ) : null}
    </div>
  );
}

function ActionTile({
  href,
  label,
  description,
}: {
  href: string;
  label: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col gap-0.5 rounded-xl border border-grayLt bg-white px-4 py-3 shadow-sm transition hover:border-rose/40"
    >
      <span className="text-sm font-semibold text-ink">{label}</span>
      <span className="text-xs text-gray">{description}</span>
    </Link>
  );
}

function MoreLink({
  href,
  label,
  badge,
}: {
  href: string;
  label: string;
  badge?: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between border-b border-grayLt/50 py-2.5 text-sm text-ink last:border-0 hover:text-rose"
    >
      <span>{label}</span>
      <span className="flex items-center gap-2 text-gray">
        {badge ? <Badge tone="gold">{badge}</Badge> : null}
        <span aria-hidden>→</span>
      </span>
    </Link>
  );
}
