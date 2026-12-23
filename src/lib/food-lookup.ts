// Barcode/name lookups against two free, keyless-or-low-friction public
// food databases. Both are "best effort": any network failure, timeout, or
// unexpected response shape returns an empty/null result rather than
// throwing, so a flaky or rate-limited external API never breaks logging --
// a client can always fall back to a manual entry or a personal custom food.
//
// Open Food Facts (https://openfoodfacts.org) is barcode-first and strong on
// packaged/branded foods, needs no API key. USDA FoodData Central
// (https://fdc.nal.usda.gov) is strong on generic/whole foods (plain
// chicken breast, a banana) but needs a free API key -- see
// USDA_FDC_API_KEY in .env.local.example. Search runs both and merges
// results; USDA search is skipped entirely when no key is configured.

export type ExternalFoodResult = {
  source: "openfoodfacts" | "usda";
  external_id: string;
  barcode: string | null;
  name: string;
  brand: string | null;
  default_serving_label: string | null;
  default_serving_grams: number | null;
  calories_per_100g: number | null;
  protein_g_per_100g: number | null;
  carbs_g_per_100g: number | null;
  fat_g_per_100g: number | null;
};

const FETCH_TIMEOUT_MS = 8000;

async function fetchJson(url: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "MeFirstFitness/1.0 (coaching app nutrition log)" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function numOrNull(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

type OffProduct = {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, unknown>;
};

function parseOffProduct(p: OffProduct, barcode: string | null): ExternalFoodResult | null {
  const name = (p.product_name ?? "").trim();
  if (!name) return null;
  const n = p.nutriments ?? {};
  return {
    source: "openfoodfacts",
    external_id: p.code ?? barcode ?? name,
    barcode: p.code ?? barcode,
    name,
    brand: p.brands ? p.brands.split(",")[0].trim() || null : null,
    default_serving_label: p.serving_size ?? null,
    default_serving_grams: numOrNull(p.serving_quantity),
    calories_per_100g: numOrNull(n["energy-kcal_100g"]),
    protein_g_per_100g: numOrNull(n["proteins_100g"]),
    carbs_g_per_100g: numOrNull(n["carbohydrates_100g"]),
    fat_g_per_100g: numOrNull(n["fat_100g"]),
  };
}

export async function fetchOpenFoodFactsByBarcode(barcode: string): Promise<ExternalFoodResult | null> {
  const trimmed = barcode.trim();
  if (!trimmed) return null;
  const data = (await fetchJson(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(trimmed)}.json`
  )) as { status?: number; product?: OffProduct } | null;
  if (!data || data.status !== 1 || !data.product) return null;
  return parseOffProduct(data.product, trimmed);
}

export async function searchOpenFoodFacts(query: string, limit = 10): Promise<ExternalFoodResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const url =
    `https://world.openfoodfacts.org/cgi/search.pl?json=1&page_size=${limit}` +
    `&search_terms=${encodeURIComponent(trimmed)}` +
    `&fields=code,product_name,brands,serving_size,serving_quantity,nutriments`;
  const data = (await fetchJson(url)) as { products?: OffProduct[] } | null;
  if (!data?.products) return [];
  return data.products
    .map((p) => parseOffProduct(p, null))
    .filter((r): r is ExternalFoodResult => r !== null);
}

type UsdaNutrient = { nutrientId?: number; nutrientName?: string; value?: number };
type UsdaFood = {
  fdcId?: number;
  description?: string;
  brandOwner?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodMeasures?: { disseminationText?: string; gramWeight?: number; rank?: number }[];
  foodNutrients?: UsdaNutrient[];
};

// Branded foods give a serving size, often with a household version
// ("2 Tbsp"); generic ones give a list of measures instead ("1 medium",
// "1 cup, sliced"), where a medium whole one is the most useful unit.
function usdaServing(f: UsdaFood): { label: string | null; grams: number | null } {
  if (f.servingSize != null && f.servingSize > 0 && f.servingSizeUnit) {
    const raw = f.servingSizeUnit.toLowerCase();
    const unit = raw.startsWith("g") ? "g" : raw.startsWith("m") ? "ml" : null;
    const size = `${f.servingSize} ${unit ?? f.servingSizeUnit}`;
    const household = f.householdServingFullText?.trim();
    return {
      label: household ? `${household} (${size})` : size,
      grams: unit ? f.servingSize : null,
    };
  }
  const measures = (f.foodMeasures ?? [])
    .filter((m) => m.disseminationText && !/not specified/i.test(m.disseminationText) && (m.gramWeight ?? 0) > 0)
    .sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  const measure = measures.find((m) => /medium/i.test(m.disseminationText!)) ?? measures[0];
  if (!measure) return { label: null, grams: null };
  return { label: `${measure.disseminationText} (${measure.gramWeight} g)`, grams: measure.gramWeight! };
}

// The search endpoint reports these per 100g regardless of food type.
// Matched by nutrientId first (stable), falling back to name (defensive
// against an id changing or being absent in a given result).
function usdaNutrientValue(nutrients: UsdaNutrient[], id: number, nameMatch: RegExp): number | null {
  const byId = nutrients.find((n) => n.nutrientId === id);
  if (byId && typeof byId.value === "number") return byId.value;
  const byName = nutrients.find((n) => n.nutrientName && nameMatch.test(n.nutrientName));
  return byName && typeof byName.value === "number" ? byName.value : null;
}

function parseUsdaFood(f: UsdaFood): ExternalFoodResult | null {
  const name = (f.description ?? "").trim();
  if (!name || f.fdcId == null) return null;
  const nutrients = f.foodNutrients ?? [];
  const serving = usdaServing(f);
  return {
    source: "usda",
    external_id: String(f.fdcId),
    barcode: null,
    name,
    brand: f.brandOwner ?? null,
    default_serving_label: serving.label,
    default_serving_grams: serving.grams,
    calories_per_100g: usdaNutrientValue(nutrients, 1008, /^energy$/i),
    protein_g_per_100g: usdaNutrientValue(nutrients, 1003, /protein/i),
    carbs_g_per_100g: usdaNutrientValue(nutrients, 1005, /carbohydrate/i),
    fat_g_per_100g: usdaNutrientValue(nutrients, 1004, /lipid|fat/i),
  };
}

export async function searchUsdaFoods(query: string, limit = 10): Promise<ExternalFoodResult[]> {
  const trimmed = query.trim();
  const apiKey = process.env.USDA_FDC_API_KEY;
  if (!trimmed || !apiKey) return [];
  const url =
    `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(apiKey)}` +
    `&query=${encodeURIComponent(trimmed)}&pageSize=${limit}`;
  const data = (await fetchJson(url)) as { foods?: UsdaFood[] } | null;
  if (!data?.foods) return [];
  return data.foods.map(parseUsdaFood).filter((r): r is ExternalFoodResult => r !== null);
}

// Runs both sources in parallel and merges -- USDA tends to win for plain
// generic foods, OFF for branded ones, so both are worth showing.
export async function searchExternalFoods(query: string, limit = 10): Promise<ExternalFoodResult[]> {
  const [off, usda] = await Promise.all([
    searchOpenFoodFacts(query, limit),
    searchUsdaFoods(query, limit),
  ]);
  return [...off, ...usda];
}
