import type { ClientIntake, ClientMinorConsent, MealSuggestion } from "@/lib/types";

export const MEAL_TYPES = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
] as const;

export function mealTypeLabel(type: MealSuggestion["meal_type"]): string | null {
  return MEAL_TYPES.find((m) => m.value === type)?.label ?? null;
}

// What to check before suggesting food. The allergy line is always there, so
// "never asked" can't be mistaken for "no allergies".
export function foodCautions(
  intake: ClientIntake | null,
  minorConsent: ClientMinorConsent | null
): string[] {
  return [
    `Food allergies: ${intake?.food_allergies || "not answered yet"}`,
    intake?.eating_disorder_history ? "Eating disorder history" : null,
    intake?.diabetes ? "Diabetes" : null,
    intake?.mcas ? "MCAS (food triggers are common)" : null,
    intake?.pregnancy_postpartum ? "Pregnancy/postpartum" : null,
    intake?.nutrition_notes ? `Nutrition notes: ${intake.nutrition_notes}` : null,
    minorConsent?.other_conditions_meds_allergies
      ? `Conditions, medications, or allergies: ${minorConsent.other_conditions_meds_allergies}`
      : null,
  ].filter((c): c is string => c !== null);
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
