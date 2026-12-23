import type { FoodItem } from "@/lib/types";

export type FoodNutrition = {
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
};

const WEIGHT_IN_GRAMS = { g: 1, oz: 28.3495, lb: 453.592 } as const;
const VOLUME_IN_ML = { cup: 236.588, tbsp: 14.7868, tsp: 4.92892, floz: 29.5735, ml: 1 } as const;

type WeightUnit = keyof typeof WEIGHT_IN_GRAMS;
type VolumeUnit = keyof typeof VOLUME_IN_ML;
export type FoodUnit = "serving" | WeightUnit | VolumeUnit;

export const FOOD_UNITS: { id: FoodUnit; label: string }[] = [
  { id: "serving", label: "servings / units" },
  { id: "g", label: "grams (g)" },
  { id: "oz", label: "ounces (oz)" },
  { id: "lb", label: "pounds (lb)" },
  { id: "cup", label: "cups" },
  { id: "tbsp", label: "tablespoons (tbsp)" },
  { id: "tsp", label: "teaspoons (tsp)" },
  { id: "floz", label: "fluid ounces (fl oz)" },
  { id: "ml", label: "milliliters (ml)" },
];

export function isFoodUnit(value: string): value is FoodUnit {
  return FOOD_UNITS.some((u) => u.id === value);
}

const isWeight = (unit: FoodUnit): unit is WeightUnit => unit in WEIGHT_IN_GRAMS;

const LABEL_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "¼": "1/4",
  "¾": "3/4",
  "⅓": "1/3",
  "⅔": "2/3",
};
const LABEL_AMOUNT =
  /(\d+\s+\d+\/\d+|\d+\/\d+|\d*[.,]?\d+)\s*(fl\.?\s*oz|fluid\s+ounces?|oza|ounces?|onz|oz|pounds?|lbs?|kg|grams?|grm|g|millilit(?:er|re)s?|mlt|ml|lit(?:er|re)s?|l|cups?|tablespoons?|tbsps?|tbs|teaspoons?|tsps?)(?![a-z])/gi;

function parseAmount(raw: string): number {
  return raw
    .replace(",", ".")
    .split(/\s+/)
    .reduce((sum, part) => {
      const [top, bottom] = part.split("/");
      return sum + (bottom ? Number(top) / Number(bottom) : Number(top));
    }, 0);
}

// Reads the weight and volume out of a serving description like
// "2 tbsp (32 g)" -- having both is what tells us how much a cup or
// spoonful of this particular food really weighs.
export function parseServingLabel(label: string | null): { grams: number | null; ml: number | null } {
  let grams: number | null = null;
  let ml: number | null = null;
  const text = (label ?? "").replace(/[½¼¾⅓⅔]/g, (c) => ` ${LABEL_FRACTIONS[c]}`);
  for (const [, rawAmount, rawUnit] of text.matchAll(LABEL_AMOUNT)) {
    const amount = parseAmount(rawAmount.trim());
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const u = rawUnit.toLowerCase();
    if (/^(fl|oza)/.test(u)) ml ??= amount * VOLUME_IN_ML.floz;
    else if (/^(ou|on|oz)/.test(u)) grams ??= amount * WEIGHT_IN_GRAMS.oz;
    else if (/^(p|lb)/.test(u)) grams ??= amount * WEIGHT_IN_GRAMS.lb;
    else if (u === "kg") grams ??= amount * 1000;
    else if (u.startsWith("g")) grams ??= amount;
    else if (u.startsWith("m")) ml ??= amount;
    else if (u.startsWith("l")) ml ??= amount * 1000;
    else if (u.startsWith("c")) ml ??= amount * VOLUME_IN_ML.cup;
    else if (/^(ta|tb)/.test(u)) ml ??= amount * VOLUME_IN_ML.tbsp;
    else ml ??= amount * VOLUME_IN_ML.tsp;
  }
  return { grams, ml };
}

function hasPer100g(item: FoodItem): boolean {
  return [
    item.calories_per_100g,
    item.protein_g_per_100g,
    item.carbs_g_per_100g,
    item.fat_g_per_100g,
  ].some((n) => n != null);
}

function servingSize(item: FoodItem): { grams: number | null; ml: number | null } {
  const label = parseServingLabel(item.default_serving_label);
  const known = item.default_serving_grams != null && item.default_serving_grams > 0;
  let grams = known ? item.default_serving_grams : label.grams;
  // Liquids are published per 100ml, so on the per-100 basis a serving
  // given only in ml can be used as-is.
  if (grams == null && hasPer100g(item)) grams = label.ml;
  return { grams, ml: label.ml };
}

type UnitSize = {
  // How much one of the unit is, in grams (per-100g foods) or in servings
  // (hand-entered foods).
  size: number;
  basis: "g" | "serving";
  // True when a volume had to be treated as weighing the same as water.
  estimated: boolean;
};

export function foodUnitSize(item: FoodItem, unit: FoodUnit): UnitSize | null {
  const serving = servingSize(item);
  const density = serving.grams != null && serving.ml != null ? serving.grams / serving.ml : null;

  if (hasPer100g(item)) {
    if (unit === "serving") {
      return serving.grams != null ? { size: serving.grams, basis: "g", estimated: false } : null;
    }
    if (isWeight(unit)) return { size: WEIGHT_IN_GRAMS[unit], basis: "g", estimated: false };
    return { size: VOLUME_IN_ML[unit] * (density ?? 1), basis: "g", estimated: density == null };
  }

  if (unit === "serving") return { size: 1, basis: "serving", estimated: false };
  const amount = isWeight(unit) ? WEIGHT_IN_GRAMS[unit] : VOLUME_IN_ML[unit];
  const direct = isWeight(unit) ? serving.grams : serving.ml;
  if (direct != null) return { size: amount / direct, basis: "serving", estimated: false };
  const other = isWeight(unit) ? serving.ml : serving.grams;
  return other != null ? { size: amount / other, basis: "serving", estimated: true } : null;
}

export function availableFoodUnits(item: FoodItem) {
  return FOOD_UNITS.filter((u) => foodUnitSize(item, u.id) != null);
}

// The snapshot a nutrition log entry stores, so the entry stays accurate to
// what was eaten even if the food is edited or removed afterward.
export function scaledFoodNutrition(item: FoodItem, quantity: number, unit: FoodUnit): FoodNutrition {
  const unitSize = foodUnitSize(item, unit);
  const amount = unitSize ? unitSize.size * quantity : null;
  const scale = (per100g: number | null, perServing: number | null) => {
    if (amount == null || !unitSize) return null;
    if (unitSize.basis === "g") return per100g == null ? null : round1((per100g * amount) / 100);
    return perServing == null ? null : round1(perServing * amount);
  };
  return {
    calories: scale(item.calories_per_100g, item.calories_per_serving),
    protein_g: scale(item.protein_g_per_100g, item.protein_g_per_serving),
    carbs_g: scale(item.carbs_g_per_100g, item.carbs_g_per_serving),
    fat_g: scale(item.fat_g_per_100g, item.fat_g_per_serving),
  };
}

// Re-expresses an amount in another unit, so switching units keeps the same
// amount of food instead of turning 60 grams into 60 ounces.
export function convertFoodQuantity(
  item: FoodItem,
  quantity: number,
  from: FoodUnit,
  to: FoodUnit
): number | null {
  const a = foodUnitSize(item, from);
  const b = foodUnitSize(item, to);
  if (!a || !b) return null;
  const converted = (quantity * a.size) / b.size;
  return converted >= 10 ? Math.round(converted * 10) / 10 : Number(converted.toPrecision(3));
}

export function formatFoodQuantity(quantity: number, unit: FoodUnit): string {
  if (unit === "serving") return `${quantity} ${quantity === 1 ? "serving" : "servings"}`;
  if (unit === "cup") return `${quantity} ${quantity <= 1 ? "cup" : "cups"}`;
  return `${quantity} ${unit === "floz" ? "fl oz" : unit}`;
}

export function defaultFoodQuantity(item: FoodItem): { quantity: number; unit: FoodUnit } {
  if (hasPer100g(item)) {
    return { quantity: round1(servingSize(item).grams ?? 100), unit: "g" };
  }
  return { quantity: 1, unit: "serving" };
}

export function foodServingLabel(item: FoodItem): string {
  if (item.default_serving_label) return item.default_serving_label;
  if (hasPer100g(item)) {
    return item.default_serving_grams ? `${item.default_serving_grams}g serving` : "100g";
  }
  return "1 serving";
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
