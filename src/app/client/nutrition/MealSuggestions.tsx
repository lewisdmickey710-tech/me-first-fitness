"use client";

import { useState, useTransition } from "react";
import { dismissMealSuggestion, logMealSuggestion } from "@/app/client/actions";
import { Badge, Button, Card } from "@/components/ui";
import { makeT, type Locale } from "@/lib/i18n";
import { mealTypeLabel } from "@/lib/meal-suggestions";
import type { MealSuggestion } from "@/lib/types";

export function MealSuggestions({
  suggestions,
  locale,
}: {
  suggestions: MealSuggestion[];
  locale: Locale;
}) {
  const t = makeT(locale);
  return (
    <Card className="space-y-3">
      <div>
        <p className="text-sm font-medium text-ink">💡 {t("Meal ideas from Mickey")}</p>
        <p className="text-xs text-gray">
          {t("Just ideas, not a plan. Try one, change it up, or skip it.")}
        </p>
      </div>
      <div className="divide-y divide-grayLt">
        {suggestions.map((s) => (
          <SuggestionRow key={s.id} suggestion={s} locale={locale} />
        ))}
      </div>
    </Card>
  );
}

function SuggestionRow({ suggestion: s, locale }: { suggestion: MealSuggestion; locale: Locale }) {
  const t = makeT(locale);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const mealType = mealTypeLabel(s.meal_type);
  const macros = [
    s.calories != null ? t("{n} cal", { n: s.calories }) : null,
    s.protein_g != null ? t("{n}g protein", { n: s.protein_g }) : null,
    s.carbs_g != null ? t("{n}g carbs", { n: s.carbs_g }) : null,
    s.fat_g != null ? t("{n}g fat", { n: s.fat_g }) : null,
  ].filter(Boolean);

  function run(action: (id: string) => Promise<{ error?: string }>, success?: string) {
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await action(s.id);
        if (result.error) setMessage({ ok: false, text: t(result.error) });
        else if (success) setMessage({ ok: true, text: success });
      } catch {
        setMessage({ ok: false, text: t("Something went wrong. Please try again.") });
      }
    });
  }

  return (
    <div className="space-y-1 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-ink">{s.title}</p>
        {mealType ? <Badge tone="teal">{t(mealType)}</Badge> : null}
      </div>
      {s.details ? <p className="whitespace-pre-line text-sm text-ink">{s.details}</p> : null}
      {s.note ? <p className="whitespace-pre-line text-sm italic text-gray">{s.note}</p> : null}
      {macros.length > 0 ? <p className="text-xs text-gray">{macros.join(" · ")}</p> : null}
      <div className="flex items-center gap-3 pt-1">
        <Button
          type="button"
          variant="secondary"
          disabled={pending}
          onClick={() => run(logMealSuggestion, t("Added to today's log ✓"))}
        >
          {t("I ate this")}
        </Button>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(dismissMealSuggestion)}
          className="text-xs text-gray hover:text-pink"
        >
          {t("Not for me")}
        </button>
        {message ? (
          <span role="status" className={`text-xs ${message.ok ? "text-teal" : "text-pink"}`}>
            {message.text}
          </span>
        ) : null}
      </div>
    </div>
  );
}
