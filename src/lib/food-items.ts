import type { FoodItem } from "@/lib/types";

export type FoodNutrition = {
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
};

// A food item can carry nutrition on either basis (see the migration
// comment on food_items for why): per-100g, used when logging a gram
// quantity, or per-serving, used when logging a servings quantity. Per-100g
// wins when both are present since a gram amount is the more precise way
// to log -- see scaledFoodNutrition for how each quantity unit picks.
export function perServingFoodNutrition(item: FoodItem): FoodNutrition {
  if (item.calories_per_100g != null && item.default_serving_grams != null) {
    const grams = item.default_serving_grams;
    const scale = (perHundred: number | null) =>
      perHundred == null ? null : round1((perHundred * grams) / 100);
    return {
      calories: scale(item.calories_per_100g),
      protein_g: scale(item.protein_g_per_100g),
      carbs_g: scale(item.carbs_g_per_100g),
      fat_g: scale(item.fat_g_per_100g),
    };
  }
  return {
    calories: item.calories_per_serving,
    protein_g: item.protein_g_per_serving,
    carbs_g: item.carbs_g_per_serving,
    fat_g: item.fat_g_per_serving,
  };
}

// What logging `quantity` of a food item (in grams, or in servings) comes
// out to -- the snapshot a nutrition log entry stores (see food_item_id /
// food_quantity / food_quantity_unit on client_nutrition_logs), so the
// entry stays accurate to what was actually eaten even if the food item is
// edited or removed from the library afterward.
export function scaledFoodNutrition(
  item: FoodItem,
  quantity: number,
  unit: "g" | "serving"
): FoodNutrition {
  if (unit === "g" && item.calories_per_100g != null) {
    const scale = (perHundred: number | null) =>
      perHundred == null ? null : round1((perHundred * quantity) / 100);
    return {
      calories: scale(item.calories_per_100g),
      protein_g: scale(item.protein_g_per_100g),
      carbs_g: scale(item.carbs_g_per_100g),
      fat_g: scale(item.fat_g_per_100g),
    };
  }
  const per = perServingFoodNutrition(item);
  const mul = (n: number | null) => (n == null ? null : round1(n * quantity));
  return {
    calories: mul(per.calories),
    protein_g: mul(per.protein_g),
    carbs_g: mul(per.carbs_g),
    fat_g: mul(per.fat_g),
  };
}

// The sensible default quantity + unit to pre-fill when logging this food,
// so "log it" doesn't start from a blank/zero amount.
export function defaultFoodQuantity(item: FoodItem): { quantity: number; unit: "g" | "serving" } {
  if (item.calories_per_100g != null) {
    return { quantity: item.default_serving_grams ?? 100, unit: "g" };
  }
  return { quantity: 1, unit: "serving" };
}

export function foodServingLabel(item: FoodItem): string {
  if (item.default_serving_label) return item.default_serving_label;
  if (item.calories_per_100g != null) {
    return item.default_serving_grams ? `${item.default_serving_grams}g serving` : "100g";
  }
  return "1 serving";
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
