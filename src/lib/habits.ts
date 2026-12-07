import type {
  ClientHabit,
  HabitCategory,
  HabitFrequency,
  HabitTimeOfDay,
  HabitTrackingType,
} from "@/lib/types";

export const HABIT_CATEGORIES: { value: HabitCategory; label: string }[] = [
  { value: "movement", label: "Movement" },
  { value: "nutrition", label: "Nutrition" },
  { value: "recovery", label: "Recovery" },
  { value: "mindset", label: "Mindset" },
  { value: "sleep", label: "Sleep" },
  { value: "other", label: "Other" },
];

export const HABIT_FREQUENCIES: { value: HabitFrequency; label: string }[] = [
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Weekdays (Mon-Fri)" },
  { value: "specific_days", label: "Specific days" },
  { value: "weekly_count", label: "A number of times per week" },
];

export const FREQUENCY_DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const HABIT_TIMES_OF_DAY: { value: HabitTimeOfDay; label: string }[] = [
  { value: "anytime", label: "Anytime" },
  { value: "evening", label: "Evening / nighttime routine" },
];

// Shared parsing for the habit edit form (category/tracking type/target/
// frequency/instructions) -- used by both the coach's and the client's own
// update-habit actions so the two can't quietly drift apart. Deliberately
// doesn't touch name/active/created_by -- those are set elsewhere.
export function parseHabitDetailsFormData(formData: FormData): {
  category: HabitCategory;
  tracking_type: HabitTrackingType;
  target_value: number | null;
  target_unit: string | null;
  frequency: HabitFrequency;
  frequency_days: number[] | null;
  frequency_count: number | null;
  instructions: string | null;
  time_of_day: HabitTimeOfDay;
} {
  const timeOfDayRaw = String(formData.get("time_of_day") ?? "anytime");
  const time_of_day = (HABIT_TIMES_OF_DAY.some((t) => t.value === timeOfDayRaw)
    ? timeOfDayRaw
    : "anytime") as HabitTimeOfDay;

  const categoryRaw = String(formData.get("category") ?? "other");
  const category = (HABIT_CATEGORIES.some((c) => c.value === categoryRaw)
    ? categoryRaw
    : "other") as HabitCategory;

  const trackingTypeRaw = String(formData.get("tracking_type") ?? "check");
  const tracking_type: HabitTrackingType = trackingTypeRaw === "quantity" ? "quantity" : "check";

  const targetValueRaw = String(formData.get("target_value") ?? "").trim();
  const target_value =
    tracking_type === "quantity" && targetValueRaw ? Number(targetValueRaw) : null;
  const targetUnitRaw = String(formData.get("target_unit") ?? "").trim();
  const target_unit = tracking_type === "quantity" && targetUnitRaw ? targetUnitRaw : null;

  const frequencyRaw = String(formData.get("frequency") ?? "daily");
  const frequency = (HABIT_FREQUENCIES.some((f) => f.value === frequencyRaw)
    ? frequencyRaw
    : "daily") as HabitFrequency;

  const frequency_days =
    frequency === "specific_days"
      ? formData
          .getAll("frequency_days")
          .map((d) => Number(d))
          .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
      : null;
  const frequencyCountRaw = String(formData.get("frequency_count") ?? "").trim();
  const frequency_count =
    frequency === "weekly_count" && frequencyCountRaw ? Number(frequencyCountRaw) : null;

  const instructionsRaw = String(formData.get("instructions") ?? "").trim();
  const instructions = instructionsRaw || null;

  return {
    category,
    tracking_type,
    target_value,
    target_unit,
    frequency,
    frequency_days,
    frequency_count,
    instructions,
    time_of_day,
  };
}

// Which calendar date a habit's "due today" slot actually refers to.
// An 'evening' habit happens the night of, but isn't logged until after,
// so checking in the next morning should be prompted about last night
// (yesterday), not a night that hasn't happened yet -- every other
// habit just uses today, same as always.
export function referenceDateForHabit(
  habit: Pick<ClientHabit, "time_of_day">,
  todayStr: string,
  yesterdayStr: string
): string {
  return habit.time_of_day === "evening" ? yesterdayStr : todayStr;
}

// Day-of-week convention throughout (0 = Sunday .. 6 = Saturday), same as
// client_schedules.day_of_week.
export function isHabitDueOn(habit: Pick<ClientHabit, "frequency" | "frequency_days">, dateStr: string): boolean {
  const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
  switch (habit.frequency) {
    case "daily":
      return true;
    case "weekdays":
      return dow >= 1 && dow <= 5;
    case "specific_days":
      return (habit.frequency_days ?? []).includes(dow);
    // A weekly-count habit ("3x/week") has no single due day -- any day is
    // fair game, progress is tracked against the week instead.
    case "weekly_count":
      return true;
    default:
      return true;
  }
}

const FREQUENCY_DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeFrequency(
  habit: Pick<ClientHabit, "frequency" | "frequency_days" | "frequency_count">
): string {
  switch (habit.frequency) {
    case "daily":
      return "Daily";
    case "weekdays":
      return "Weekdays";
    case "specific_days": {
      const days = (habit.frequency_days ?? []).slice().sort();
      return days.length > 0
        ? days.map((d) => FREQUENCY_DAY_SHORT[d]).join("/")
        : "Specific days";
    }
    case "weekly_count":
      return `${habit.frequency_count ?? 1}x/week`;
    default:
      return "Daily";
  }
}

// Walks backward day by day from `asOfDateStr`, counting consecutive DUE
// days that were logged, stopping at the first due-but-unlogged day (a
// not-due day is simply skipped, neither breaking nor extending the
// streak). Not meaningful for a weekly_count habit -- there's no single
// due day to walk, so callers should show weekly progress instead (see
// weeklyCountProgress below) and skip calling this.
export function computeHabitStreak(
  habit: Pick<ClientHabit, "frequency" | "frequency_days">,
  loggedDates: Set<string>,
  asOfDateStr: string
): number {
  let streak = 0;
  const cursor = new Date(`${asOfDateStr}T00:00:00Z`);
  for (let i = 0; i < 366; i++) {
    const dateStr = cursor.toISOString().slice(0, 10);
    if (isHabitDueOn(habit, dateStr)) {
      if (!loggedDates.has(dateStr)) break;
      streak++;
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

// How many of the current week's (Sun-Sat) logs count toward a
// weekly_count habit's target so far.
export function weeklyCountProgress(
  loggedDatesThisWeek: Set<string>,
  habit: Pick<ClientHabit, "frequency_count">
): { done: number; target: number } {
  return { done: loggedDatesThisWeek.size, target: habit.frequency_count ?? 1 };
}

// Whether a given day's log satisfies a quantity habit's target -- used to
// decide whether a quantity habit counts as "done" for streak purposes.
// No target set at all just means "logged anything counts".
export function quantityMeetsTarget(
  value: number | null | undefined,
  habit: Pick<ClientHabit, "target_value">
): boolean {
  if (value == null) return false;
  if (habit.target_value == null) return value > 0;
  return value >= habit.target_value;
}
