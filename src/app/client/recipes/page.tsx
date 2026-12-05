import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { createClient } from "@/lib/supabase/server";
import { getMyClient } from "@/lib/current-client";
import { addRecipe, archiveRecipe, unarchiveRecipe, updateRecipe } from "@/app/client/actions";
import { Button, Card, Collapsible, EmptyState, Heart, Input, Textarea } from "@/components/ui";
import { makeT } from "@/lib/i18n";
import type { ClientRecipe } from "@/lib/types";
import { perServing } from "@/lib/recipes";

export default async function ClientRecipesPage() {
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

  const [{ data: activeRecipes }, { data: pausedRecipes }] = await Promise.all([
    supabase
      .from("client_recipes")
      .select("*")
      .eq("client_id", me.id)
      .eq("active", true)
      .order("created_at") as unknown as Promise<{ data: ClientRecipe[] | null }>,
    supabase
      .from("client_recipes")
      .select("*")
      .eq("client_id", me.id)
      .eq("active", false)
      .order("created_at") as unknown as Promise<{ data: ClientRecipe[] | null }>,
  ]);

  const recipes = activeRecipes ?? [];

  return (
    <div className="space-y-6">
      <BackLink href="/client/nutrition" />

      <div>
        <h1 className="text-xl font-semibold text-ink">
          <Heart className="mr-1.5" />
          {t("My recipes")}
        </h1>
        <p className="mt-1 text-sm text-gray">
          {t(
            "Save a recipe once -- meal-prep batches, go-to meals, anything you eat more than once -- then call it back from your nutrition log instead of re-entering the macros every time."
          )}
        </p>
      </div>

      {recipes.length === 0 ? (
        <EmptyState
          title={t("No recipes yet")}
          body={t("Add one below -- enter the nutrition info for the whole batch and how many servings it makes, and the app works out the rest.")}
        />
      ) : (
        <div className="space-y-3">
          {recipes.map((recipe) => {
            const per = perServing(recipe);
            return (
              <Card key={recipe.id} className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-ink">{recipe.name}</p>
                    <p className="text-xs text-gray">
                      {t("{n} servings", { n: recipe.servings })} ·{" "}
                      {t("per serving")}:{" "}
                      {[
                        per.calories != null ? t("{n} cal", { n: per.calories }) : null,
                        per.protein_g != null ? t("{n}g protein", { n: per.protein_g }) : null,
                        per.carbs_g != null ? t("{n}g carbs", { n: per.carbs_g }) : null,
                        per.fat_g != null ? t("{n}g fat", { n: per.fat_g }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <form action={async () => { "use server"; await archiveRecipe(recipe.id); }}>
                    <button
                      type="submit"
                      className="shrink-0 text-xs text-gray hover:text-pink"
                      aria-label={t("Pause {name}", { name: recipe.name })}
                    >
                      {t("Pause")}
                    </button>
                  </form>
                </div>

                {recipe.ingredients ? (
                  <div>
                    <p className="text-xs font-medium text-gray">{t("Ingredients")}</p>
                    <p className="whitespace-pre-line text-sm text-ink">{recipe.ingredients}</p>
                  </div>
                ) : null}
                {recipe.instructions ? (
                  <div>
                    <p className="text-xs font-medium text-gray">{t("Instructions")}</p>
                    <p className="whitespace-pre-line text-sm text-ink">{recipe.instructions}</p>
                  </div>
                ) : null}
                {recipe.notes ? (
                  <p className="text-xs italic text-gray">{recipe.notes}</p>
                ) : null}

                <Collapsible label={t("Edit recipe")} labelClassName="text-xs font-medium text-rose">
                  <RecipeForm
                    t={t}
                    defaultValues={recipe}
                    action={async (formData: FormData) => {
                      "use server";
                      await updateRecipe(recipe.id, formData);
                    }}
                    submitLabel={t("Save")}
                  />
                </Collapsible>
              </Card>
            );
          })}
        </div>
      )}

      {(pausedRecipes ?? []).length > 0 && (
        <Collapsible label={t("Paused recipes ({n})", { n: (pausedRecipes ?? []).length })}>
          <div className="space-y-2">
            {(pausedRecipes ?? []).map((recipe) => (
              <div
                key={recipe.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-grayLt bg-white px-3 py-2"
              >
                <span className="truncate text-sm text-gray">{recipe.name}</span>
                <form action={async () => { "use server"; await unarchiveRecipe(recipe.id); }}>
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
        <Collapsible label={t("+ Add a recipe")} defaultOpen={recipes.length === 0}>
          <RecipeForm
            t={t}
            action={async (formData: FormData) => {
              "use server";
              await addRecipe(formData);
            }}
            submitLabel={t("Add")}
          />
        </Collapsible>
      </Card>

      <p className="text-center text-xs text-gray">
        <Link href="/client/nutrition" className="hover:text-ink hover:underline">
          {t("← Back to nutrition log")}
        </Link>
      </p>
    </div>
  );
}

function RecipeForm({
  t,
  defaultValues,
  action,
  submitLabel,
}: {
  t: (key: string, vars?: Record<string, string | number>) => string;
  defaultValues?: ClientRecipe;
  action: (formData: FormData) => void | Promise<void>;
  submitLabel: string;
}) {
  return (
    <form action={action} className="space-y-3">
      <div>
        <label className="mb-1 block text-xs text-gray">{t("Recipe name")}</label>
        <Input name="name" defaultValue={defaultValues?.name ?? ""} placeholder={t("e.g. Bean salad")} required />
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray">
          {t("Servings this batch makes")}
        </label>
        <Input
          type="number"
          step="any"
          min={0.1}
          name="servings"
          defaultValue={defaultValues?.servings ?? 1}
          className="w-24"
          required
        />
      </div>

      <div>
        <p className="mb-1 text-xs text-gray">
          {t("Nutrition for the whole batch -- not per serving, the app works that out")}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs text-gray">{t("Calories")}</label>
            <Input type="number" name="calories" defaultValue={defaultValues?.calories ?? ""} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray">{t("Protein (g)")}</label>
            <Input type="number" name="protein_g" defaultValue={defaultValues?.protein_g ?? ""} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray">{t("Carbs (g)")}</label>
            <Input type="number" name="carbs_g" defaultValue={defaultValues?.carbs_g ?? ""} />
          </div>
          <div>
            <label className="mb-1 block text-xs text-gray">{t("Fat (g)")}</label>
            <Input type="number" name="fat_g" defaultValue={defaultValues?.fat_g ?? ""} />
          </div>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray">{t("Ingredients (optional)")}</label>
        <Textarea
          name="ingredients"
          rows={3}
          defaultValue={defaultValues?.ingredients ?? ""}
          placeholder={t("One per line")}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray">{t("Instructions (optional)")}</label>
        <Textarea name="instructions" rows={3} defaultValue={defaultValues?.instructions ?? ""} />
      </div>

      <div>
        <label className="mb-1 block text-xs text-gray">{t("Notes (optional)")}</label>
        <Textarea name="notes" rows={2} defaultValue={defaultValues?.notes ?? ""} />
      </div>

      <Button type="submit" variant="secondary">
        {submitLabel}
      </Button>
    </form>
  );
}
