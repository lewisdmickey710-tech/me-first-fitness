import type { ClientRecipe } from "@/lib/types";

export type RecipeNutrition = {
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
};

// A recipe stores nutrition for the whole batch (however it's actually
// known -- a recipe calculator, a label, a guess) plus how many servings
// that batch makes. Per-serving is just that divided out -- callers show
// this rather than asking the client to have pre-divided it themselves.
export function perServing(recipe: Pick<ClientRecipe, "servings" | "calories" | "protein_g" | "carbs_g" | "fat_g">): RecipeNutrition {
  const servings = recipe.servings > 0 ? recipe.servings : 1;
  const div = (n: number | null) => (n == null ? null : round1(n / servings));
  return {
    calories: div(recipe.calories),
    protein_g: div(recipe.protein_g),
    carbs_g: div(recipe.carbs_g),
    fat_g: div(recipe.fat_g),
  };
}

// What logging `servingsEaten` of a recipe actually comes out to -- the
// snapshot a nutrition log entry stores, so the entry stays accurate to
// what was eaten even if the recipe is edited or deleted afterward.
export function scaledNutrition(
  recipe: Pick<ClientRecipe, "servings" | "calories" | "protein_g" | "carbs_g" | "fat_g">,
  servingsEaten: number
): RecipeNutrition {
  const per = perServing(recipe);
  const mul = (n: number | null) => (n == null ? null : round1(n * servingsEaten));
  return {
    calories: mul(per.calories),
    protein_g: mul(per.protein_g),
    carbs_g: mul(per.carbs_g),
    fat_g: mul(per.fat_g),
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
