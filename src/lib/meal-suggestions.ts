import type { MealSuggestion } from "@/lib/types";

export const MEAL_TYPES = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
] as const;

export function mealTypeLabel(type: MealSuggestion["meal_type"]): string | null {
  return MEAL_TYPES.find((m) => m.value === type)?.label ?? null;
}

// One entry per idea for the "reuse" picker, newest first, however many
// clients it was sent to.
export function distinctIdeas(suggestions: MealSuggestion[]): MealSuggestion[] {
  const seen = new Map<string, MealSuggestion>();
  for (const s of suggestions) {
    const key = s.title.trim().toLowerCase();
    if (!seen.has(key)) seen.set(key, s);
  }
  return [...seen.values()];
}
