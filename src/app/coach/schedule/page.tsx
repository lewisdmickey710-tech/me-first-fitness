import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { coachCancelSession, coachCancelSessionAsClient } from "@/app/coach/actions";
import { ScheduleGrid, type RequestChip } from "./ScheduleGrid";
import { ConfirmButton } from "@/components/confirm-button";
import { Badge, Card, EmptyState, Heart } from "@/components/ui";
import { cadenceMatchesWeek, DAY_NAMES, formatTimeOfDay } from "@/lib/schedule";
import { nowInBusinessTz, toDateString } from "@/lib/timezone";
import { isLateCancellation, lateCancellationFeeAmount } from "@/lib/cancellation";
import type {
  ClientSchedule,
  CoachAvailability,
  CoachBlockedDate,
  PaymentSchedule,
  SessionOccurrence,
  SessionRequest,
} from "@/lib/types";

const WEEKDAY_SHORT = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const WEEK_LABEL_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const STATUS_LABEL: Record<string, string> = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  late_cancelled: "Late cancelled",
  rescheduled: "Rescheduled",
};

const MONTH_LABEL_FMT = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

type ScheduleRow = ClientSchedule & {
  clients: { id: string; name: string; session_mode: string | null } | null;
};

interface DaySession {
  clientId: string;
  clientName: string;
  timeOfDay: string | null;
  label: string | null;
  isHeld: boolean;
  paymentSchedule: PaymentSchedule | null;
}

export default async function CoachSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{
    month?: string;
    date?: string;
    week?: string;
    pickupClientId?: string;
    pickupDate?: string;
  }>;
}) {
  const supabase = await createClient();
  const {
    month: monthParam,
    date: dateParam,
    week: weekParam,
    pickupClientId,
    pickupDate,
  } = await searchParams;

  const now = nowInBusinessTz();
  const todayStr = toDateString(now);

  let year = now.getUTCFullYear();
  let month = now.getUTCMonth();
  if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const [y, m] = monthParam.split("-").map(Number);
    year = y;
    month = m - 1;
  }
  const monthKey = `${year}-${String(month + 1).padStart(2, "0")}`;

  const firstOfMonth = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const leadingBlanks = firstOfMonth.getUTCDay();
  const firstDateStr = toDateString(firstOfMonth);
  const lastDateStr = toDateString(new Date(Date.UTC(year, month, daysInMonth)));

  let weekStart: Date;
  if (weekParam && /^\d{4}-\d{2}-\d{2}$/.test(weekParam)) {
    weekStart = new Date(`${weekParam}T00:00:00Z`);
  } else {
    weekStart = new Date(`${todayStr}T00:00:00Z`);
    weekStart.setUTCDate(weekStart.getUTCDate() - weekStart.getUTCDay());
  }
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setUTCDate(d.getUTCDate() + i);
    const dateStr = toDateString(d);
    return {
      date: dateStr,
      dayOfWeek: d.getUTCDay(),
      label: `${WEEKDAY_SHORT[d.getUTCDay()]} ${WEEK_LABEL_FMT.format(d)}`,
    };
  });
  const weekStartStr = weekDays[0].date;
  const weekEndStr = weekDays[6].date;
  const prevWeekDate = new Date(weekStart);
  prevWeekDate.setUTCDate(prevWeekDate.getUTCDate() - 7);
  const nextWeekDate = new Date(weekStart);
  nextWeekDate.setUTCDate(nextWeekDate.getUTCDate() + 7);
  const weekLabel = `${WEEK_LABEL_FMT.format(weekStart)} – ${WEEK_LABEL_FMT.format(
    new Date(`${weekEndStr}T00:00:00Z`)
  )}`;

  // Jumping by a calendar month (not just 4 weeks) from wherever the grid
  // is now, re-aligned back to that week's Sunday -- lets her cover a lot
  // of ground fast (checking availability two months out, say) without
  // clicking "Next week" a dozen times.
  function sundayOnOrBefore(d: Date): Date {
    const result = new Date(d);
    result.setUTCDate(result.getUTCDate() - result.getUTCDay());
    return result;
  }
  const prevMonthWeekDate = sundayOnOrBefore(
    new Date(Date.UTC(weekStart.getUTCFullYear(), weekStart.getUTCMonth() - 1, weekStart.getUTCDate()))
  );
  const nextMonthWeekDate = sundayOnOrBefore(
    new Date(Date.UTC(weekStart.getUTCFullYear(), weekStart.getUTCMonth() + 1, weekStart.getUTCDate()))
  );

  const [
    { data: schedules },
    { data: monthOccurrences },
    { data: allClients },
    { data: availability },
    { data: weekBlocks },
    { data: weekOccurrences },
    { data: openRequests },
    { data: overduePayments },
    { data: weekSessions },
    { data: monthLeadAssessments },
    { data: weekLeadAssessmentRows },
  ] = await Promise.all([
    supabase
      .from("client_schedules")
      .select("*, clients(id, name, session_mode)")
      .eq("active", true) as unknown as Promise<{ data: ScheduleRow[] | null }>,
    supabase
      .from("session_occurrences")
      .select("*")
      .gte("occurrence_date", firstDateStr)
      .lte("occurrence_date", lastDateStr) as unknown as Promise<{
      data: SessionOccurrence[] | null;
    }>,
    supabase.from("clients").select("id, name, hold_started_at, payment_schedule") as unknown as Promise<{
      data:
        | {
            id: string;
            name: string;
            hold_started_at: string | null;
            payment_schedule: PaymentSchedule | null;
          }[]
        | null;
    }>,
    supabase.from("coach_availability").select("*") as unknown as Promise<{
      data: CoachAvailability[] | null;
    }>,
    supabase
      .from("coach_blocked_dates")
      .select("*")
      .gte("blocked_date", weekStartStr)
      .lte("blocked_date", weekEndStr) as unknown as Promise<{
      data: CoachBlockedDate[] | null;
    }>,
    supabase
      .from("session_occurrences")
      .select("client_id, occurrence_date, notes, duration_minutes, status")
      .gte("occurrence_date", weekStartStr)
      .lte("occurrence_date", weekEndStr) as unknown as Promise<{
      data:
        | {
            client_id: string;
            occurrence_date: string;
            notes: string | null;
            duration_minutes: number;
            status: string;
          }[]
        | null;
    }>,
    supabase
      .from("requests")
      .select("*, clients(id, name)")
      .in("status", ["pending", "countered"])
      // Class/workshop interest isn't a time-slot request -- it doesn't
      // belong in this grid's pick-up/accept/counter-offer flow at all,
      // it has its own simple list on the Classes page.
      .neq("request_type", "class_interest") as unknown as Promise<{
      data: (SessionRequest & { clients: { id: string; name: string } | null })[] | null;
    }>,
    supabase
      .from("payments")
      .select("client_id")
      .is("paid_on", null)
      .is("waived_on", null)
      .neq("kind", "late_cancellation_fee")
      .lt("due_date", todayStr) as unknown as Promise<{
      data: { client_id: string }[] | null;
    }>,
    supabase
      .from("sessions")
      .select("client_id, date")
      .gte("date", weekStartStr)
      .lte("date", weekEndStr) as unknown as Promise<{
      data: { client_id: string; date: string }[] | null;
    }>,
    // Confirming a lead's assessment request (coach/leads/[id]/page.tsx)
    // records the actual agreed date/time here -- a real booking, not
    // just a status label -- so it needs to show up on this calendar the
    // same way a client session does. Month range for the day-count
    // bubbles below, separately from the week range for the grid, same
    // split as monthOccurrences/weekOccurrences above (the visible week
    // can fall outside the currently-displayed month).
    supabase
      .from("lead_assessment_requests")
      .select("id, lead_id, confirmed_date, confirmed_time, leads(name)")
      .eq("status", "confirmed")
      .gte("confirmed_date", firstDateStr)
      .lte("confirmed_date", lastDateStr) as unknown as Promise<{
      data:
        | {
            id: string;
            lead_id: string;
            confirmed_date: string;
            confirmed_time: string;
            leads: { name: string } | null;
          }[]
        | null;
    }>,
    supabase
      .from("lead_assessment_requests")
      .select("id, lead_id, confirmed_date, confirmed_time, leads(name)")
      .eq("status", "confirmed")
      .gte("confirmed_date", weekStartStr)
      .lte("confirmed_date", weekEndStr) as unknown as Promise<{
      data:
        | {
            id: string;
            lead_id: string;
            confirmed_date: string;
            confirmed_time: string;
            leads: { name: string } | null;
          }[]
        | null;
    }>,
  ]);

  const clientNameById = new Map((allClients ?? []).map((c) => [c.id, c.name]));
  const clientPaymentScheduleById = new Map(
    (allClients ?? []).map((c) => [c.id, c.payment_schedule])
  );

  const monthLeadAssessmentsByDate = new Map<
    string,
    { leadId: string; leadName: string; time: string | null }[]
  >();
  for (const a of monthLeadAssessments ?? []) {
    const list = monthLeadAssessmentsByDate.get(a.confirmed_date) ?? [];
    list.push({
      leadId: a.lead_id,
      leadName: a.leads?.name ?? "A lead",
      time: a.confirmed_time,
    });
    monthLeadAssessmentsByDate.set(a.confirmed_date, list);
  }
  // No separate duration is captured for an assessment -- same default
  // length as a standard session.
  const ASSESSMENT_DURATION_MINUTES = 60;
  const weekLeadAssessments = (weekLeadAssessmentRows ?? []).map((a) => ({
    leadId: a.lead_id,
    leadName: a.leads?.name ?? "A lead",
    date: a.confirmed_date,
    timeOfDay: a.confirmed_time,
    durationMinutes: ASSESSMENT_DURATION_MINUTES,
  }));
  const overdueClientIds = [
    ...new Set((overduePayments ?? []).map((p) => p.client_id)),
  ];
  // A held client isn't training right now -- their recurring slot still
  // renders (so she knows not to plan on running it), but as an inert
  // placeholder rather than a real booking.
  const heldClientIds = new Set(
    (allClients ?? []).filter((c) => c.hold_started_at).map((c) => c.id)
  );

  // Virtual clients are async-programming by design -- no standing weekly
  // slot -- so a stray client_schedules row left over from before that was
  // enforced shouldn't render as a recurring booking bubble here.
  const activeSchedules = (schedules ?? []).filter(
    (s) => s.clients && s.clients.session_mode !== "virtual"
  );
  const scheduleByDayOfWeek = new Map<number, ScheduleRow[]>();
  for (const s of activeSchedules) {
    const list = scheduleByDayOfWeek.get(s.day_of_week) ?? [];
    list.push(s);
    scheduleByDayOfWeek.set(s.day_of_week, list);
  }

  const weekOccByClientDate = new Map(
    (weekOccurrences ?? []).map((o) => [`${o.client_id}:${o.occurrence_date}`, o])
  );
  // Logging a session (sessions table) never touches session_occurrences --
  // they're independent, so "was this actually dealt with" has to check
  // both: an occurrence row marked completed, or a real logged session on
  // that date.
  const loggedSessionDates = new Set(
    (weekSessions ?? []).map((s) => `${s.client_id}:${s.date}`)
  );
  function isResolved(clientId: string, date: string): boolean {
    const override = weekOccByClientDate.get(`${clientId}:${date}`);
    return override?.status === "completed" || loggedSessionDates.has(`${clientId}:${date}`);
  }

  const weekBookings: {
    clientId: string;
    date: string;
    timeOfDay: string;
    clientName: string;
    durationMinutes: number;
    clientScheduleId: string | null;
    isHeld: boolean;
    resolved: boolean;
  }[] = [];
  for (const day of weekDays) {
    for (const s of scheduleByDayOfWeek.get(day.dayOfWeek) ?? []) {
      if (!cadenceMatchesWeek(s.anchor_date, s.cadence, day.date)) continue;
      // A recurring day only shows as booked if nothing's overridden that
      // specific date away from it -- any occurrence override for this
      // date (cancelled, rescheduled, or a "scheduled" one-off time from
      // a same-day reschedule) supersedes the recurring default, or it'd
      // render pink at both its old and new time. "Completed" doesn't
      // supersede it -- that's just a marker that the recurring slot as
      // scheduled actually happened.
      const override = weekOccByClientDate.get(`${s.client_id}:${day.date}`);
      if (override && override.status !== "completed") {
        continue;
      }
      weekBookings.push({
        clientId: s.client_id,
        date: day.date,
        timeOfDay: s.time_of_day,
        clientName: s.clients!.name,
        durationMinutes: s.duration_minutes,
        clientScheduleId: s.id,
        isHeld: heldClientIds.has(s.client_id),
        resolved: isResolved(s.client_id, day.date),
      });
    }
  }
  for (const o of weekOccurrences ?? []) {
    if (o.status !== "scheduled") continue;
    const timeMatch = o.notes?.match(/Confirmed request — (\d{2}:\d{2})/);
    if (!timeMatch) continue;
    weekBookings.push({
      clientId: o.client_id,
      date: o.occurrence_date,
      timeOfDay: timeMatch[1],
      clientName: clientNameById.get(o.client_id) ?? "Client",
      durationMinutes: o.duration_minutes,
      clientScheduleId: null,
      isHeld: heldClientIds.has(o.client_id),
      resolved: loggedSessionDates.has(`${o.client_id}:${o.occurrence_date}`),
    });
  }

  const requestChips: RequestChip[] = (openRequests ?? []).map((r) => ({
    id: r.id,
    clientId: r.client_id,
    clientName: r.clients?.name ?? clientNameById.get(r.client_id) ?? "Client",
    date: r.status === "countered" ? r.countered_date : r.preferred_date,
    time: r.status === "countered" ? r.countered_time : r.preferred_time,
    durationMinutes: r.duration_minutes,
    status: r.status as "pending" | "countered",
  }));

  const occurrencesByDate = new Map<string, SessionOccurrence[]>();
  const occurrenceByClientDate = new Map<string, SessionOccurrence>();
  for (const o of monthOccurrences ?? []) {
    const list = occurrencesByDate.get(o.occurrence_date) ?? [];
    list.push(o);
    occurrencesByDate.set(o.occurrence_date, list);
    occurrenceByClientDate.set(`${o.client_id}:${o.occurrence_date}`, o);
  }

  // A date's sessions = whoever has a recurring weekly time matching that
  // weekday, plus anyone with a one-off session_occurrences row for that
  // exact date (e.g. a confirmed time request) who isn't already covered
  // by a recurring match. Includes cancelled/blocked/held ones too (with
  // isHeld/their true status still visible below) rather than hiding them
  // outright -- realSessionCount, below, is what actually reflects "how
  // many sessions really happen that day."
  function sessionsForDate(dateStr: string, dayOfWeek: number): DaySession[] {
    const fromSchedule: DaySession[] = (scheduleByDayOfWeek.get(dayOfWeek) ?? [])
      .filter((s) => cadenceMatchesWeek(s.anchor_date, s.cadence, dateStr))
      .map((s) => ({
        clientId: s.client_id,
        clientName: s.clients?.name ?? clientNameById.get(s.client_id) ?? "Client",
        timeOfDay: s.time_of_day,
        label: s.label,
        isHeld: heldClientIds.has(s.client_id),
        paymentSchedule: clientPaymentScheduleById.get(s.client_id) ?? null,
      })
    );
    const covered = new Set(fromSchedule.map((s) => s.clientId));
    const fromOccurrenceOnly: DaySession[] = (occurrencesByDate.get(dateStr) ?? [])
      .filter((o) => !covered.has(o.client_id) && o.status !== "rescheduled")
      .map((o) => ({
        clientId: o.client_id,
        clientName: clientNameById.get(o.client_id) ?? "Client",
        timeOfDay: null,
        label: o.notes,
        isHeld: heldClientIds.has(o.client_id),
        paymentSchedule: clientPaymentScheduleById.get(o.client_id) ?? null,
      }));
    return [...fromSchedule, ...fromOccurrenceOnly];
  }

  // How many of a date's sessions are actually real -- excludes anyone
  // whose slot was cancelled/late-cancelled/blocked/rescheduled away for
  // that exact date, and excludes held clients' placeholders, so the
  // month-view count bubble reflects sessions she can actually plan to
  // run rather than just "recurring matches, regardless of status."
  function realSessionCount(dateStr: string, sessions: DaySession[]): number {
    return sessions.filter((s) => {
      if (s.isHeld) return false;
      const status = occurrenceByClientDate.get(`${s.clientId}:${dateStr}`)?.status;
      return !status || status === "scheduled" || status === "completed";
    }).length;
  }

  const cells: { day: number; date: string; count: number }[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(Date.UTC(year, month, day));
    const dateStr = toDateString(date);
    const daySessions = sessionsForDate(dateStr, date.getUTCDay());
    cells.push({
      day,
      date: dateStr,
      count:
        realSessionCount(dateStr, daySessions) +
        (monthLeadAssessmentsByDate.get(dateStr)?.length ?? 0),
    });
  }

  const selectedDate = dateParam ?? (monthKey === todayStr.slice(0, 7) ? todayStr : null);
  const selectedCell = cells.find((c) => c.date === selectedDate) ?? null;
  const selectedSessions = selectedCell
    ? sessionsForDate(
        selectedCell.date,
        new Date(`${selectedCell.date}T00:00:00Z`).getUTCDay()
      ).sort((a, b) => (a.timeOfDay ?? "99:99").localeCompare(b.timeOfDay ?? "99:99"))
    : [];
  const selectedLeadAssessments = selectedCell
    ? (monthLeadAssessmentsByDate.get(selectedCell.date) ?? []).sort((a, b) =>
        (a.time ?? "99:99").localeCompare(b.time ?? "99:99")
      )
    : [];

  const prevMonthDate = new Date(Date.UTC(year, month - 1, 1));
  const nextMonthDate = new Date(Date.UTC(year, month + 1, 1));
  const prevMonthKey = `${prevMonthDate.getUTCFullYear()}-${String(prevMonthDate.getUTCMonth() + 1).padStart(2, "0")}`;
  const nextMonthKey = `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-ink">
          <Heart className="mr-1.5" />
          Your schedule
        </h1>
        <Link
          href="/coach/availability"
          className="shrink-0 rounded-xl bg-white px-3 py-1.5 text-sm font-medium text-ink shadow-sm hover:bg-rose hover:text-white"
        >
          Availability
        </Link>
      </div>
      <p className="text-sm text-gray">
        Teal is available time, light pink is booked (with client initials),
        dark pink is blocked, light purple is a time request waiting on you,
        solid purple is a confirmed lead assessment, and faded gray is a held
        client&apos;s usual time — a placeholder, not a real session.
      </p>

      {/* Breaks out of the page's centered max-w-3xl column -- that width
          cap is meant for comfortable text reading, but on a wide-enough
          screen (a phone in landscape, a tablet, a desktop) it leaves the
          calendar with unused margins on both sides instead of using the
          space it actually benefits from. */}
      <div className="relative left-1/2 right-1/2 -mx-[50vw] w-screen px-2">
        <Card className="mx-auto max-w-5xl space-y-3">
          <p className="font-medium text-ink">This week</p>
          <ScheduleGrid
            weekDays={weekDays}
            availability={(availability ?? []).map((a) => ({
              dayOfWeek: a.day_of_week,
              startTime: a.start_time,
              endTime: a.end_time,
            }))}
            blocks={(weekBlocks ?? []).map((b) => ({
              date: b.blocked_date,
              startTime: b.start_time,
              endTime: b.end_time,
              reason: b.reason,
            }))}
            bookings={weekBookings}
            leadAssessments={weekLeadAssessments}
            requests={requestChips}
            clients={[...(allClients ?? [])]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((c) => ({ id: c.id, name: c.name, paymentSchedule: c.payment_schedule }))}
            prevWeekHref={`/coach/schedule?week=${toDateString(prevWeekDate)}`}
            nextWeekHref={`/coach/schedule?week=${toDateString(nextWeekDate)}`}
            prevMonthHref={`/coach/schedule?week=${toDateString(prevMonthWeekDate)}`}
            nextMonthHref={`/coach/schedule?week=${toDateString(nextMonthWeekDate)}`}
            weekLabel={weekLabel}
            todayStr={todayStr}
            overdueClientIds={overdueClientIds}
            autoPickupClientId={pickupClientId}
            autoPickupDate={pickupDate}
          />
        </Card>
      </div>

      <p className="text-sm font-medium text-gray">Full month</p>

      <Card>
        <div className="flex items-center justify-between">
          <Link
            href={`/coach/schedule?month=${prevMonthKey}`}
            className="rounded-lg px-2 py-1 text-sm text-gray hover:text-ink"
          >
            ← Prev
          </Link>
          <p className="font-medium text-ink">
            {MONTH_LABEL_FMT.format(firstOfMonth)}
          </p>
          <Link
            href={`/coach/schedule?month=${nextMonthKey}`}
            className="rounded-lg px-2 py-1 text-sm text-gray hover:text-ink"
          >
            Next →
          </Link>
        </div>

        <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs text-gray">
          {WEEKDAY_SHORT.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <div key={`blank-${i}`} />
          ))}
          {cells.map((cell) => {
            const isSelected = cell.date === selectedDate;
            const isToday = cell.date === todayStr;
            return (
              <Link
                key={cell.date}
                href={`/coach/schedule?month=${monthKey}&date=${cell.date}&week=${toDateString(
                  sundayOnOrBefore(new Date(`${cell.date}T00:00:00Z`))
                )}`}
                className={`flex flex-col items-center gap-0.5 rounded-lg py-2 text-sm ${
                  isSelected
                    ? "bg-rose text-white"
                    : isToday
                      ? "border border-rose text-ink"
                      : "text-ink hover:bg-bg"
                }`}
              >
                {cell.day}
                {cell.count > 0 ? (
                  <span
                    className={`rounded-full px-1.5 text-[10px] font-medium ${
                      isSelected ? "bg-white/25 text-white" : "bg-teal/15 text-teal"
                    }`}
                  >
                    {cell.count}
                  </span>
                ) : (
                  <span className="h-3.5" />
                )}
              </Link>
            );
          })}
        </div>
      </Card>

      {!selectedCell || (selectedSessions.length === 0 && selectedLeadAssessments.length === 0) ? (
        <EmptyState
          title="No sessions that day"
          body="Tap a highlighted date on the calendar to see who's scheduled."
        />
      ) : (
        <div className="space-y-3">
          <p className="text-sm font-medium text-gray">
            {DAY_NAMES[new Date(`${selectedCell.date}T00:00:00Z`).getUTCDay()]},{" "}
            {selectedCell.date}
          </p>
          {selectedLeadAssessments.map((a) => (
            <Card key={a.leadId} className="border-purple/40 bg-purple/5">
              <div className="flex items-center justify-between">
                <div>
                  <Link
                    href={`/coach/leads/${a.leadId}/assessment`}
                    className="font-medium text-ink hover:text-rose"
                  >
                    {a.leadName}
                  </Link>
                  <p className="text-sm text-gray">
                    {a.time ? formatTimeOfDay(a.time) : "Time not set"}
                  </p>
                </div>
                <Badge tone="purple">Lead assessment</Badge>
              </div>
            </Card>
          ))}
          {selectedSessions.map((s) => {
            const occurrence = occurrenceByClientDate.get(
              `${s.clientId}:${selectedCell.date}`
            );
            const status = occurrence?.status ?? "scheduled";
            const isPast = selectedCell.date < todayStr;
            const cancellable = status === "scheduled" && !s.isHeld;
            const late = s.timeOfDay
              ? isLateCancellation(selectedCell.date, s.timeOfDay)
              : false;
            const feeAmount = lateCancellationFeeAmount(s.paymentSchedule);
            return (
              <Card
                key={s.clientId}
                className={`space-y-2 ${s.isHeld ? "opacity-50" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <Link
                      href={`/coach/clients/${s.clientId}`}
                      className="font-medium text-ink hover:text-rose"
                    >
                      {s.clientName}
                    </Link>
                    <p className="text-sm text-gray">
                      {s.timeOfDay ? formatTimeOfDay(s.timeOfDay) : s.label}
                      {s.timeOfDay && s.label ? ` · ${s.label}` : ""}
                    </p>
                  </div>
                  {s.isHeld ? (
                    <Badge tone="gray">On hold — not a real session</Badge>
                  ) : (
                    <Badge tone={status === "completed" ? "green" : status === "scheduled" ? "teal" : "pink"}>
                      {STATUS_LABEL[status] ?? "Scheduled"}
                      {(status === "cancelled" || status === "late_cancelled") &&
                      occurrence?.cancelled_by
                        ? occurrence.cancelled_by === "coach"
                          ? " (by you)"
                          : " (by client)"
                        : ""}
                    </Badge>
                  )}
                </div>
                {s.isHeld ? (
                  <p className="text-xs text-gray">
                    {s.clientName} is on hold — this is just a placeholder for
                    where their usual time would fall. Nothing to do here.
                  </p>
                ) : null}
                {cancellable && !isPast ? (
                  <div className="flex flex-wrap gap-2">
                    <form
                      action={async () => {
                        "use server";
                        await coachCancelSession(
                          s.clientId,
                          selectedCell.date,
                          null,
                          false,
                          s.timeOfDay
                        );
                      }}
                    >
                      <ConfirmButton
                        variant="danger"
                        confirmText={`Cancel ${s.clientName}'s session on ${selectedCell.date} and email them?`}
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
                              s.clientId,
                              selectedCell.date,
                              null,
                              s.timeOfDay,
                              false
                            );
                          }}
                        >
                          <ConfirmButton
                            variant="secondary"
                            confirmText={`This is inside the 12-hour window — charge ${s.clientName} the $${feeAmount} late cancellation fee?`}
                          >
                            Client unavailable — charge ${feeAmount}
                          </ConfirmButton>
                        </form>
                        <form
                          action={async () => {
                            "use server";
                            await coachCancelSessionAsClient(
                              s.clientId,
                              selectedCell.date,
                              null,
                              s.timeOfDay,
                              true
                            );
                          }}
                        >
                          <ConfirmButton
                            variant="secondary"
                            confirmText={`This is inside the 12-hour window — waive the late cancellation fee for ${s.clientName}?`}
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
                            s.clientId,
                            selectedCell.date,
                            null,
                            s.timeOfDay,
                            true
                          );
                        }}
                      >
                        <ConfirmButton
                          variant="secondary"
                          confirmText={`Cancel ${s.clientName}'s session on ${selectedCell.date} — client unavailable, no charge?`}
                        >
                          Client unavailable
                        </ConfirmButton>
                      </form>
                    )}
                  </div>
                ) : null}
                {cancellable && isPast ? (
                  <div className="space-y-1">
                    <p className="text-xs text-gray">
                      This date&apos;s already passed — mark what actually happened,
                      recorded quietly with no email to {s.clientName}.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <form
                        action={async () => {
                          "use server";
                          await coachCancelSession(
                            s.clientId,
                            selectedCell.date,
                            null,
                            false,
                            s.timeOfDay,
                            true
                          );
                        }}
                      >
                        <ConfirmButton
                          variant="secondary"
                          confirmText={`Retroactively mark ${s.clientName}'s session on ${selectedCell.date} as cancelled? No email will be sent.`}
                        >
                          Retro-mark cancelled
                        </ConfirmButton>
                      </form>
                      {late ? (
                        <>
                          <form
                            action={async () => {
                              "use server";
                              await coachCancelSessionAsClient(
                                s.clientId,
                                selectedCell.date,
                                null,
                                s.timeOfDay,
                                false,
                                true
                              );
                            }}
                          >
                            <ConfirmButton
                              variant="secondary"
                              confirmText={`Retroactively mark this as a late cancellation and charge ${s.clientName} the $${feeAmount} fee? No email will be sent.`}
                            >
                              Retro-mark client unavailable — charge ${feeAmount}
                            </ConfirmButton>
                          </form>
                          <form
                            action={async () => {
                              "use server";
                              await coachCancelSessionAsClient(
                                s.clientId,
                                selectedCell.date,
                                null,
                                s.timeOfDay,
                                true,
                                true
                              );
                            }}
                          >
                            <ConfirmButton
                              variant="secondary"
                              confirmText={`Retroactively mark this as a late cancellation for ${s.clientName}, fee waived? No email will be sent.`}
                            >
                              Retro-mark client unavailable — waive fee
                            </ConfirmButton>
                          </form>
                        </>
                      ) : (
                        <form
                          action={async () => {
                            "use server";
                            await coachCancelSessionAsClient(
                              s.clientId,
                              selectedCell.date,
                              null,
                              s.timeOfDay,
                              true,
                              true
                            );
                          }}
                        >
                          <ConfirmButton
                            variant="secondary"
                            confirmText={`Retroactively mark ${s.clientName}'s session on ${selectedCell.date} as client unavailable, no charge? No email will be sent.`}
                          >
                            Retro-mark client unavailable
                          </ConfirmButton>
                        </form>
                      )}
                    </div>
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
