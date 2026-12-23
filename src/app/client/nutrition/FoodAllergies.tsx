"use client";

import { useState, useTransition } from "react";
import { saveFoodAllergies } from "@/app/client/actions";
import { Button, Card, Input } from "@/components/ui";
import { makeT, type Locale } from "@/lib/i18n";

// Clients who finished their intake before this question existed never see
// that form again, so it's asked here until they answer.
export function FoodAllergies({ initial, locale }: { initial: string | null; locale: Locale }) {
  const t = makeT(locale);
  const [editing, setEditing] = useState(!initial);
  const [value, setValue] = useState(initial ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(answer: string) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveFoodAllergies(answer);
        if (result.error) {
          setError(t(result.error));
          return;
        }
        setValue(answer);
        setEditing(false);
      } catch {
        setError(t("Something went wrong. Please try again."));
      }
    });
  }

  if (!editing) {
    return (
      <p className="text-xs text-gray">
        {t("Food allergies")}: <span className="text-ink">{value}</span>{" "}
        <button type="button" onClick={() => setEditing(true)} className="text-rose hover:underline">
          {t("Update")}
        </button>
      </p>
    );
  }

  return (
    <Card className="space-y-3 border-gold/50 bg-gold/5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(value.trim());
        }}
        className="space-y-3"
      >
        <label htmlFor="food-allergies" className="block text-sm font-medium text-ink">
          {t("Do you have any food allergies or intolerances?")}
        </label>
        <p className="text-xs text-gray">
          {t("Mickey sees this when sending you meal ideas.")}
        </p>
        <Input
          id="food-allergies"
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("e.g. peanuts, dairy")}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" disabled={pending || !value.trim()}>
            {t("Save")}
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={() => save(t("None"))}>
            {t("No food allergies")}
          </Button>
        </div>
        {error ? (
          <p role="alert" className="text-xs text-pink">
            {error}
          </p>
        ) : null}
      </form>
    </Card>
  );
}
