"use client";

import { useState, useTransition } from "react";
import { sendMealSuggestion } from "@/app/coach/actions";
import { Button, Collapsible, Input, Select, Textarea } from "@/components/ui";
import { MEAL_TYPES } from "@/lib/meal-suggestions";
import type { MealSuggestion } from "@/lib/types";

const MACROS = [
  { key: "calories", label: "Calories" },
  { key: "protein_g", label: "Protein (g)" },
  { key: "carbs_g", label: "Carbs (g)" },
  { key: "fat_g", label: "Fat (g)" },
] as const;

const BLANK = {
  title: "",
  meal_type: "",
  details: "",
  note: "",
  calories: "",
  protein_g: "",
  carbs_g: "",
  fat_g: "",
};

type Recipient = { id: string; name: string; cautions: string[] };

// Sends to the one client it's opened from, or -- given a recipients list --
// to whichever of them are picked.
export function MealSuggestionForm({
  clientId,
  recipients = [],
  pastIdeas,
}: {
  clientId?: string;
  recipients?: Recipient[];
  pastIdeas: MealSuggestion[];
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [values, setValues] = useState(BLANK);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function set(key: keyof typeof BLANK, value: string) {
    setStatus(null);
    setValues((v) => ({ ...v, [key]: value }));
  }

  function toggle(id: string) {
    setStatus(null);
    setPicked((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  }

  // The personal note stays blank -- it was written to someone else.
  function reuse(id: string) {
    const idea = pastIdeas.find((p) => p.id === id);
    if (!idea) return;
    setStatus(null);
    setValues({
      title: idea.title,
      meal_type: idea.meal_type ?? "",
      details: idea.details ?? "",
      note: "",
      calories: idea.calories?.toString() ?? "",
      protein_g: idea.protein_g?.toString() ?? "",
      carbs_g: idea.carbs_g?.toString() ?? "",
      fat_g: idea.fat_g?.toString() ?? "",
    });
  }

  const sendTo = clientId ? [clientId] : picked;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    const formData = new FormData();
    for (const [key, value] of Object.entries(values)) formData.set(key, value);
    startTransition(async () => {
      try {
        const result = await sendMealSuggestion(sendTo, formData);
        if (result.error) {
          setStatus({ ok: false, text: result.error });
          return;
        }
        setValues(BLANK);
        setPicked([]);
        setStatus({
          ok: true,
          text: clientId
            ? "Sent ✓"
            : `Sent to ${sendTo.length} ${sendTo.length === 1 ? "client" : "clients"} ✓`,
        });
      } catch {
        setStatus({ ok: false, text: "That didn't send. Check your connection and try again." });
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {pastIdeas.length > 0 ? (
        <Select
          aria-label="Reuse a past idea"
          value=""
          onChange={(e) => reuse(e.target.value)}
        >
          <option value="">Reuse a past idea...</option>
          {pastIdeas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </Select>
      ) : null}
      <Input
        aria-label="Meal idea"
        required
        value={values.title}
        onChange={(e) => set("title", e.target.value)}
        placeholder="e.g. Greek yogurt bowl"
      />
      <Select
        aria-label="Good for"
        value={values.meal_type}
        onChange={(e) => set("meal_type", e.target.value)}
      >
        <option value="">Any time of day</option>
        {MEAL_TYPES.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </Select>
      <Textarea
        aria-label="What's in it"
        rows={3}
        value={values.details}
        onChange={(e) => set("details", e.target.value)}
        placeholder="What's in it, how to make it, easy swaps (optional)"
      />
      <Textarea
        aria-label="Personal note"
        rows={2}
        value={values.note}
        onChange={(e) => set("note", e.target.value)}
        placeholder={clientId ? "Why you thought of them (optional)" : "Note to everyone you pick (optional)"}
      />
      <Collapsible label="Add numbers (optional)" labelClassName="text-xs font-medium text-rose">
        <div className="grid grid-cols-2 gap-2">
          {MACROS.map((m) => (
            <div key={m.key}>
              <label className="mb-1 block text-xs text-gray">{m.label}</label>
              <Input
                type="number"
                min={0}
                step="any"
                aria-label={m.label}
                value={values[m.key]}
                onChange={(e) => set(m.key, e.target.value)}
              />
            </div>
          ))}
        </div>
      </Collapsible>
      {!clientId ? (
        <fieldset>
          <legend className="mb-1 text-sm font-medium text-ink">Who gets it</legend>
          <div className="divide-y divide-grayLt">
            {recipients.map((r) => (
              <label key={r.id} className="flex items-start gap-3 py-2">
                <input
                  type="checkbox"
                  checked={picked.includes(r.id)}
                  onChange={() => toggle(r.id)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-rose"
                />
                <span className="min-w-0">
                  <span className="block text-sm text-ink">{r.name}</span>
                  <span className="block text-xs text-gray">{r.cautions.join(" · ")}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending || !values.title.trim() || sendTo.length === 0}>
          {pending
            ? "Sending..."
            : clientId || picked.length === 0
              ? "Send suggestion"
              : `Send to ${picked.length} ${picked.length === 1 ? "client" : "clients"}`}
        </Button>
        {status ? (
          <span role="status" className={`text-xs ${status.ok ? "text-teal" : "text-pink"}`}>
            {status.text}
          </span>
        ) : null}
      </div>
    </form>
  );
}
