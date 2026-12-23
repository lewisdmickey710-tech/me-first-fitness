import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { createClient } from "@/lib/supabase/server";
import { getMyClient } from "@/lib/current-client";
import { deleteNutritionLog, logNutritionFromRecipe } from "@/app/client/actions";
import { Badge, Button, Card, EmptyState, Heart, Input, Select } from "@/components/ui";
import { toDateString, nowInBusinessTz } from "@/lib/timezone";
import { makeT } from "@/lib/i18n";
import { ItemReplyDisplay } from "@/components/item-reply-display";
import type { ClientIntake, ClientNutritionLog, ClientRecipe, CoachItemReply, MealSuggestion } from "@/lib/types";
import { NutritionLogForm } from "@/app/client/nutrition/NutritionLogForm";
import { FoodLogger } from "@/app/client/nutrition/FoodLogger";
import { FoodAllergies } from "@/app/client/nutrition/FoodAllergies";
import { MealSuggestions } from "@/app/client/nutrition/MealSuggestions";

export default async function ClientNutritionPage() {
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
  const todayStr = toDateString(nowInBusinessTz());

  const { data: nutritionLogs } = (await supabase
    .from("client_nutrition_logs")
    .select("*")
    .eq("client_id", me.id)
    .order("log_date", { ascending: false })
    .limit(20)) as { data: ClientNutritionLog[] | null };

  const { data: recipes } = (await supabase
    .from("client_recipes")
    .select("*")
    .eq("client_id", me.id)
    .eq("active", true)
    .order("name")) as { data: ClientRecipe[] | null };

  const { data: intake } = (await supabase
    .from("client_intake")
    .select("*")
    .eq("client_id", me.id)
    .maybeSingle()) as { data: ClientIntake | null };

  const { data: suggestions } = (await supabase
    .from("meal_suggestions")
    .select("*")
    .eq("client_id", me.id)
    .is("dismissed_at", null)
    .order("created_at", { ascending: false })
    .limit(10)) as { data: MealSuggestion[] | null };

  const { data: itemReplies } = (await supabase
    .from("coach_item_replies")
    .select("*")
    .eq("client_id", me.id)
    .eq("item_type", "nutrition")) as { data: CoachItemReply[] | null };
  const replyByItemId = new Map((itemReplies ?? []).map((r) => [r.item_id, r]));

  const photoUrlByPath = new Map<string, string>();
  const photoPaths = [
    ...new Set((nutritionLogs ?? []).map((n) => n.photo_path).filter(Boolean)),
  ] as string[];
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
    <div className="space-y-6">
      <BackLink href="/client/dashboard" />

      <div>
        <h1 className="text-xl font-semibold text-ink">
          <Heart className="mr-1.5" />
          {t("Nutrition log")}
        </h1>
        <p className="mt-1 text-sm text-gray">
          {t("Use whatever style fits you — a quick photo, hunger/fullness and satisfaction notes, numbers, or any mix. Nothing here is required.")}
        </p>
      </div>

      {me.calorie_goal_enabled && me.daily_calorie_goal ? (
        <Card className="border-teal/40 bg-teal/5">
          <p className="text-sm text-gray">{t("Your daily calorie goal")}</p>
          <p className="text-2xl font-semibold text-ink">
            {me.daily_calorie_goal} <span className="text-sm font-normal text-gray">{t("cal")}</span>
          </p>
        </Card>
      ) : null}

      {intake ? (
        <FoodAllergies initial={intake.food_allergies ?? null} locale={me.language} />
      ) : null}

      {(suggestions ?? []).length > 0 ? (
        <MealSuggestions suggestions={suggestions!} locale={me.language} />
      ) : null}

      <FoodLogger clientId={me.id} todayStr={todayStr} locale={me.language} />

      {(recipes ?? []).length > 0 ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-ink">{t("Log from a recipe")}</p>
            <Link href="/client/recipes" className="text-xs text-rose hover:underline">
              {t("My recipes →")}
            </Link>
          </div>
          <form
            action={async (formData: FormData) => {
              "use server";
              await logNutritionFromRecipe(formData);
            }}
            className="grid grid-cols-2 gap-3"
          >
            <div className="col-span-2">
              <label className="mb-1 block text-xs text-gray">{t("Recipe")}</label>
              <Select name="recipe_id" required defaultValue="">
                <option value="" disabled>
                  {t("Choose a recipe")}
                </option>
                {recipes!.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-gray">{t("Servings eaten")}</label>
              <Input type="number" step="any" min={0.1} name="servings_eaten" defaultValue={1} />
            </div>
            <div>
              <label className="mb-1 block text-xs text-gray">{t("Date")}</label>
              <Input type="date" name="log_date" required defaultValue={todayStr} />
            </div>
            <div className="col-span-2">
              <Button type="submit" variant="secondary">
                {t("Log it")}
              </Button>
            </div>
          </form>
        </Card>
      ) : (
        <p className="text-xs text-gray">
          <Link href="/client/recipes" className="text-rose hover:underline">
            {t("Save a recipe")}
          </Link>{" "}
          {t("to log a meal you eat often in one tap instead of re-entering it every time.")}
        </p>
      )}

      <NutritionLogForm clientId={me.id} todayStr={todayStr} locale={me.language} />

      {(nutritionLogs ?? []).length > 0 ? (
        <div className="space-y-2">
          {groupNutritionLogsByDate(nutritionLogs!).map((day) => {
            const dayTotals = sumNutritionTotals(day.entries);
            return (
              <Card key={day.date}>
                <div className="flex items-center justify-between">
                  <p className="font-medium text-ink">{day.date}</p>
                  {dayTotals ? (
                    <p className="text-xs text-gray">
                      {[
                        dayTotals.calories != null ? t("{n} cal", { n: dayTotals.calories }) : null,
                        dayTotals.protein_g != null ? t("{n}g protein", { n: dayTotals.protein_g }) : null,
                        dayTotals.carbs_g != null ? t("{n}g carbs", { n: dayTotals.carbs_g }) : null,
                        dayTotals.fat_g != null ? t("{n}g fat", { n: dayTotals.fat_g }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  ) : null}
                </div>
                <div className="mt-2 divide-y divide-grayLt">
                  {day.entries.map((n) => (
                    <div key={n.id} className="py-2 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-ink">
                          {n.meal_label || t("Meal")}
                        </p>
                        <div className="flex items-center gap-2">
                          {n.recipe_id ? (
                            <Badge tone="teal">
                              {n.servings_logged
                                ? t("📋 {n} servings", { n: n.servings_logged })
                                : t("📋 recipe")}
                            </Badge>
                          ) : null}
                          <form
                            action={async () => {
                              "use server";
                              await deleteNutritionLog(n.id);
                            }}
                          >
                            <button
                              type="submit"
                              className="text-xs text-gray hover:text-pink"
                            >
                              {t("Delete")}
                            </button>
                          </form>
                        </div>
                      </div>
                      {n.photo_path && photoUrlByPath.has(n.photo_path) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={photoUrlByPath.get(n.photo_path)}
                          alt={t("Food photo")}
                          className="mt-2 max-h-64 w-full rounded-xl object-cover"
                        />
                      ) : null}
                      {n.description ? (
                        <p className="mt-1 text-sm text-ink">{n.description}</p>
                      ) : null}
                      <p className="mt-1 text-xs text-gray">
                        {[
                          n.hunger_before ? t("hunger {n}/10", { n: n.hunger_before }) : null,
                          n.fullness_after ? t("fullness {n}/10", { n: n.fullness_after }) : null,
                          n.satisfaction ? t("satisfaction {n}/5", { n: n.satisfaction }) : null,
                          n.calories ? t("{n} cal", { n: n.calories }) : null,
                          n.protein_g ? t("{n}g protein", { n: n.protein_g }) : null,
                          n.carbs_g ? t("{n}g carbs", { n: n.carbs_g }) : null,
                          n.fat_g ? t("{n}g fat", { n: n.fat_g }) : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {n.notes ? (
                        <p className="mt-1 text-sm text-gray">{n.notes}</p>
                      ) : null}
                      <div className="mt-2">
                        <ItemReplyDisplay
                          emoji={replyByItemId.get(n.id)?.emoji ?? null}
                          note={replyByItemId.get(n.id)?.note ?? null}
                          locale={me.language}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      ) : null}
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
