import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { createClient } from "@/lib/supabase/server";
import { getMyClient } from "@/lib/current-client";
import {
  addHabit,
  archiveHabit,
  cycleHabitLog,
  logHabitQuantity,
  unarchiveHabit,
  updateHabit,
  upsertHabitLogNote,
} from "@/app/client/actions";
import { Badge, Button, Card, Collapsible, EmptyState, Heart, Input, Select, Textarea } from "@/components/ui";
import { nowInBusinessTz, toDateString, weekDates } from "@/lib/timezone";
import { makeT } from "@/lib/i18n";
import type { ClientHabit, ClientHabitLog, HabitCategory } from "@/lib/types";
import {
  computeHabitStreak,
  describeFrequency,
  FREQUENCY_DAY_LABELS,
  HABIT_CATEGORIES,
  HABIT_FREQUENCIES,
  HABIT_TIMES_OF_DAY,
  isHabitDueOn,
  quantityMeetsTarget,
  weeklyCountProgress,
} from "@/lib/habits";

const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

const LEVEL_CLASS: Record<number, string> = {
  1: "border-teal bg-teal",
  2: "border-gold bg-gold",
  3: "border-pink bg-pink",
};

const CATEGORY_TONE: Record<HabitCategory, "teal" | "green" | "purple" | "gold" | "rose" | "gray"> = {
  movement: "teal",
  nutrition: "green",
  recovery: "purple",
  mindset: "gold",
  sleep: "rose",
  other: "gray",
};

export default async function ClientHabitsPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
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
  const { week: weekParam } = await searchParams;
  const weekOffset = Math.min(0, Math.trunc(Number(weekParam ?? 0)) || 0);

  const supabase = await createClient();
  const now = nowInBusinessTz();
  const todayStr = toDateString(now);
  const last7Days = weekDates(now, weekOffset);
  const thisWeekDays = weekOffset === 0 ? last7Days : weekDates(now, 0);
  const historyStart = toDateString(new Date(now.getTime() - 366 * 86400000));

  const [{ data: activeHabits }, { data: pausedHabits }, { data: habitLogs }] = await Promise.all([
    supabase
      .from("client_habits")
      .select("*")
      .eq("client_id", me.id)
      .eq("active", true)
      .order("created_at") as unknown as Promise<{ data: ClientHabit[] | null }>,
    supabase
      .from("client_habits")
      .select("*")
      .eq("client_id", me.id)
      .eq("active", false)
      .order("created_at") as unknown as Promise<{ data: ClientHabit[] | null }>,
    supabase
      .from("client_habit_logs")
      .select("*")
      .eq("client_id", me.id)
      .gte("log_date", historyStart) as unknown as Promise<{
      data: ClientHabitLog[] | null;
    }>,
  ]);

  const logsByHabit = new Map<string, Map<string, ClientHabitLog>>();
  for (const log of habitLogs ?? []) {
    if (!logsByHabit.has(log.habit_id)) logsByHabit.set(log.habit_id, new Map());
    logsByHabit.get(log.habit_id)!.set(log.log_date, log);
  }

  const habits = activeHabits ?? [];

  return (
    <div className="space-y-6">
      <BackLink href="/client/dashboard" />

      <div>
        <h1 className="text-xl font-semibold text-ink">
          <Heart className="mr-1.5" />
          {t("Habits")}
        </h1>
        <p className="mt-1 text-sm text-gray">
          {t(
            "Set a cadence or target for anything you want to build consistency on. For a simple habit, tap a day to cycle it through a level —"
          )}{" "}
          <span className="font-medium text-teal">{t("teal")}</span> →{" "}
          <span className="font-medium text-gold">{t("gold")}</span> →{" "}
          <span className="font-medium text-pink">{t("pink")}</span>{" "}
          {t("→ clear. Use it however makes sense to you — done/not done, or how mild to severe something was.")}
        </p>
      </div>

      <div className="flex items-center justify-between">
        <Link
          href={`/client/habits?week=${weekOffset - 1}`}
          className="rounded-lg px-2 py-1 text-sm text-gray hover:text-ink"
        >
          {t("← Prev week")}
        </Link>
        <p className="text-xs text-gray">
          {last7Days[0]} – {last7Days[6]}
        </p>
        {weekOffset < 0 ? (
          <Link
            href={`/client/habits?week=${weekOffset + 1}`}
            className="rounded-lg px-2 py-1 text-sm text-gray hover:text-ink"
          >
            {t("Next week →")}
          </Link>
        ) : (
          <span className="px-2 py-1 text-sm text-grayLt">{t("Next week →")}</span>
        )}
      </div>

      {habits.length === 0 ? (
        <EmptyState
          title={t("No habits yet")}
          body={t("Add something you want to build consistency on — a stretch, a med, a walk, anything.")}
        />
      ) : (
        <div className="space-y-4">
          {habits.map((habit) => {
            const logs = logsByHabit.get(habit.id) ?? new Map<string, ClientHabitLog>();
            const loggedDates = new Set(
              Array.from(logs.entries())
                .filter(([, log]) =>
                  habit.tracking_type === "quantity"
                    ? quantityMeetsTarget(log.value, habit)
                    : (log.level ?? 0) >= 1
                )
                .map(([date]) => date)
            );
            const streak = computeHabitStreak(habit, loggedDates, todayStr);
            const weeklyProgress =
              habit.frequency === "weekly_count"
                ? weeklyCountProgress(
                    new Set(thisWeekDays.filter((d) => loggedDates.has(d))),
                    habit
                  )
                : null;
            const todaysLog = logs.get(todayStr);

            return (
              <Card key={habit.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-ink">{habit.name}</span>
                      {habit.created_by === "coach" && (
                        <Badge tone="rose">{t("from coach")}</Badge>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                      <Badge tone={CATEGORY_TONE[habit.category]}>
                        {t(HABIT_CATEGORIES.find((c) => c.value === habit.category)?.label ?? habit.category)}
                      </Badge>
                      <span className="text-xs text-gray">{describeFrequency(habit)}</span>
                      {habit.time_of_day === "evening" ? (
                        <Badge tone="purple">🌙 {t("Evening")}</Badge>
                      ) : null}
                      {weeklyProgress ? (
                        <Badge tone="gold">
                          {weeklyProgress.done}/{weeklyProgress.target} {t("this week")}
                        </Badge>
                      ) : streak > 0 ? (
                        <Badge tone="teal">
                          🔥 {t("{n}-day streak", { n: streak })}
                        </Badge>
                      ) : null}
                    </div>
                    {habit.instructions && (
                      <p className="mt-1 text-xs italic text-gray">{habit.instructions}</p>
                    )}
                  </div>
                  <form action={async () => { "use server"; await archiveHabit(habit.id); }}>
                    <button
                      type="submit"
                      className="shrink-0 text-xs text-gray hover:text-pink"
                      aria-label={t("Pause {name}", { name: habit.name })}
                    >
                      {t("Pause")}
                    </button>
                  </form>
                </div>

                {habit.tracking_type === "quantity" ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-7 gap-1 text-center text-xs">
                      {last7Days.map((d) => {
                        const due = isHabitDueOn(habit, d);
                        const log = logs.get(d);
                        const met = log && quantityMeetsTarget(log.value, habit);
                        return (
                          <div
                            key={d}
                            className={`rounded-lg border py-1 ${
                              met
                                ? "border-teal bg-teal/10 text-teal"
                                : log?.value != null
                                  ? "border-gold bg-gold/10 text-gold"
                                  : due
                                    ? "border-grayLt text-grayLt"
                                    : "border-transparent text-grayLt/50"
                            } ${d === todayStr ? "ring-1 ring-rose" : ""}`}
                          >
                            {log?.value ?? "–"}
                          </div>
                        );
                      })}
                    </div>
                    <form
                      action={async (formData: FormData) => {
                        "use server";
                        const raw = String(formData.get("value") ?? "").trim();
                        await logHabitQuantity(habit.id, todayStr, raw ? Number(raw) : null);
                      }}
                      className="flex items-center gap-2"
                    >
                      <Input
                        type="number"
                        step="any"
                        name="value"
                        defaultValue={todaysLog?.value ?? ""}
                        placeholder={t("Today")}
                        className="w-24"
                      />
                      <span className="text-xs text-gray">
                        {habit.target_unit ?? ""}
                        {habit.target_value != null && (
                          <> · {t("target {n}", { n: habit.target_value })}</>
                        )}
                      </span>
                      <Button type="submit" variant="secondary" className="ml-auto">
                        {t("Log")}
                      </Button>
                    </form>
                  </div>
                ) : (
                  <div className="grid grid-cols-7 gap-1">
                    {last7Days.map((d) => {
                      const due = isHabitDueOn(habit, d);
                      const level = logs.get(d)?.level;
                      return (
                        <form
                          key={`${habit.id}-${d}`}
                          action={async () => {
                            "use server";
                            await cycleHabitLog(habit.id, d);
                          }}
                          className="flex flex-col items-center gap-0.5"
                        >
                          <span
                            className={`text-[10px] ${d === todayStr ? "font-semibold text-rose" : "text-gray"}`}
                          >
                            {WEEKDAY_SHORT[new Date(`${d}T00:00:00Z`).getUTCDay()]}
                          </span>
                          <button
                            type="submit"
                            className={`h-7 w-7 rounded-full border transition ${
                              level
                                ? LEVEL_CLASS[level]
                                : due
                                  ? "border-grayLt bg-white hover:border-rose/40"
                                  : "border-grayLt/40 bg-white hover:border-rose/40"
                            }`}
                            aria-label={
                              level
                                ? t("Level {n} — tap to change", { n: level })
                                : t("Tap to log")
                            }
                          />
                        </form>
                      );
                    })}
                  </div>
                )}

                <form
                  action={async (formData: FormData) => {
                    "use server";
                    await upsertHabitLogNote(formData);
                  }}
                  className="flex items-center gap-2"
                >
                  <input type="hidden" name="habit_id" value={habit.id} />
                  <input type="hidden" name="log_date" value={todayStr} />
                  <Textarea
                    name="note"
                    rows={1}
                    defaultValue={todaysLog?.note ?? ""}
                    placeholder={t("Note for today (optional)")}
                    className="flex-1"
                  />
                  <Button type="submit" variant="secondary">
                    {t("Save")}
                  </Button>
                </form>

                <Collapsible label={t("Edit habit")} labelClassName="text-xs font-medium text-rose">
                  <form
                    action={async (formData: FormData) => {
                      "use server";
                      await updateHabit(habit.id, formData);
                    }}
                    className="space-y-3"
                  >
                    <HabitDetailsFields t={t} defaultValues={habit} />
                    <Button type="submit" variant="secondary">
                      {t("Save")}
                    </Button>
                  </form>
                </Collapsible>
              </Card>
            );
          })}
        </div>
      )}

      {(pausedHabits ?? []).length > 0 && (
        <Collapsible label={t("Paused habits ({n})", { n: (pausedHabits ?? []).length })}>
          <div className="space-y-2">
            {(pausedHabits ?? []).map((habit) => (
              <div
                key={habit.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-grayLt bg-white px-3 py-2"
              >
                <span className="truncate text-sm text-gray">{habit.name}</span>
                <form action={async () => { "use server"; await unarchiveHabit(habit.id); }}>
                  <button type="submit" className="shrink-0 text-xs text-rose hover:underline">
                    {t("Unpause")}
                  </button>
                </form>
              </div>
            ))}
          </div>
        </Collapsible>
      )}

      <Card>
        <Collapsible label={t("+ Add a habit")} defaultOpen={habits.length === 0}>
          <form
            action={async (formData: FormData) => {
              "use server";
              await addHabit(formData);
            }}
            className="space-y-3"
          >
            <Input name="name" placeholder={t("New habit (e.g. stretch before bed)")} required />

            <HabitDetailsFields t={t} />

            <Button type="submit" variant="secondary">
              {t("Add")}
            </Button>
          </form>
        </Collapsible>
      </Card>
    </div>
  );
}

// Shared by the add form and each habit's edit form -- everything
// parseHabitDetailsFormData reads except name, which only the add form
// sets.
function HabitDetailsFields({
  t,
  defaultValues,
}: {
  t: (key: string, vars?: Record<string, string | number>) => string;
  defaultValues?: ClientHabit;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs text-gray">{t("Category")}</label>
          <Select name="category" defaultValue={defaultValues?.category ?? "other"}>
            {HABIT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {t(c.label)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-xs text-gray">{t("Frequency")}</label>
          <Select name="frequency" defaultValue={defaultValues?.frequency ?? "daily"}>
            {HABIT_FREQUENCIES.map((f) => (
              <option key={f.value} value={f.value}>
                {t(f.label)}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray">
          {t("If \"Specific days\" — which ones")}
        </label>
        <div className="flex flex-wrap gap-2">
          {FREQUENCY_DAY_LABELS.map((label, dow) => (
            <label key={dow} className="flex items-center gap-1 text-xs text-ink">
              <input
                type="checkbox"
                name="frequency_days"
                value={dow}
                defaultChecked={(defaultValues?.frequency_days ?? []).includes(dow)}
                className="h-3.5 w-3.5"
              />
              {t(label)}
            </label>
          ))}
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray">
          {t("If \"A number of times per week\" — how many")}
        </label>
        <Input
          type="number"
          name="frequency_count"
          min={1}
          max={7}
          placeholder={t("e.g. 3")}
          defaultValue={defaultValues?.frequency_count ?? ""}
          className="w-24"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray">{t("Tracking")}</label>
        <Select name="tracking_type" defaultValue={defaultValues?.tracking_type ?? "check"}>
          <option value="check">{t("Simple check (done / not done, or mild to severe)")}</option>
          <option value="quantity">{t("A number each day (e.g. glasses of water)")}</option>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs text-gray">{t("Target (quantity habits only)")}</label>
          <Input
            type="number"
            step="any"
            name="target_value"
            placeholder={t("e.g. 8")}
            defaultValue={defaultValues?.target_value ?? ""}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-gray">{t("Unit")}</label>
          <Input name="target_unit" placeholder={t("e.g. glasses")} defaultValue={defaultValues?.target_unit ?? ""} />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray">{t("When")}</label>
        <Select name="time_of_day" defaultValue={defaultValues?.time_of_day ?? "anytime"}>
          {HABIT_TIMES_OF_DAY.map((o) => (
            <option key={o.value} value={o.value}>
              {t(o.label)}
            </option>
          ))}
        </Select>
        <p className="mt-1 text-xs text-gray">
          {t(
            "An evening/nighttime routine shows up on your dashboard the next morning as last night's, not today's -- so you're reminded about the night that already happened."
          )}
        </p>
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray">{t("Notes to yourself (optional)")}</label>
        <Textarea
          name="instructions"
          rows={2}
          placeholder={t("Any detail that helps you remember what this means")}
          defaultValue={defaultValues?.instructions ?? ""}
        />
      </div>
    </>
  );
}
