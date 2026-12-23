"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  searchFoodItems,
  lookupFoodByBarcode,
  logFoodItem,
  addPersonalFoodItem,
} from "@/app/client/actions";
import {
  availableFoodUnits,
  convertFoodQuantity,
  defaultFoodQuantity,
  foodServingLabel,
  foodUnitSize,
  scaledFoodNutrition,
  type FoodUnit,
} from "@/lib/food-items";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { Badge, Button, Card, Collapsible, Input, Select } from "@/components/ui";
import { makeT, type Locale } from "@/lib/i18n";
import type { FoodItem } from "@/lib/types";

function sourceBadge(item: FoodItem, clientId: string) {
  if (item.source === "custom") {
    return item.created_by_client_id === clientId ? "Your food" : "Coach's library";
  }
  if (item.source === "openfoodfacts") return "Open Food Facts";
  return "USDA";
}

export function FoodLogger({
  clientId,
  todayStr,
  locale,
}: {
  clientId: string;
  todayStr: string;
  locale: Locale;
}) {
  const t = makeT(locale);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FoodItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<FoodItem | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState<FoodUnit>("serving");
  const [mealLabel, setMealLabel] = useState("");
  const [logDate, setLogDate] = useState(todayStr);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const searchSeq = useRef(0);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      return;
    }
    const seq = ++searchSeq.current;
    const handle = setTimeout(() => {
      setSearching(true);
      searchFoodItems(query)
        .then((found) => {
          if (searchSeq.current === seq) setResults(found);
        })
        .catch((err) => {
          if (searchSeq.current === seq) {
            setError(err instanceof Error ? err.message : "Something went wrong.");
          }
        })
        .finally(() => {
          if (searchSeq.current === seq) setSearching(false);
        });
    }, 400);
    return () => clearTimeout(handle);
  }, [query]);

  function pickItem(item: FoodItem) {
    setNotFoundMsg(null);
    setSelected(item);
    const def = defaultFoodQuantity(item);
    setQuantity(String(def.quantity));
    setUnit(def.unit);
    setMealLabel("");
    setLogDate(todayStr);
    setError(null);
  }

  function onBarcodeDetected(barcode: string) {
    setScannerOpen(false);
    setError(null);
    setSearching(true);
    lookupFoodByBarcode(barcode)
      .then((item) => {
        if (item) pickItem(item);
        else setNotFoundMsg(t("No match found for that barcode. Try searching by name, or add it below."));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Something went wrong."))
      .finally(() => setSearching(false));
  }

  function changeUnit(next: FoodUnit) {
    if (selected && Number(quantity) > 0) {
      const converted = convertFoodQuantity(selected, Number(quantity), unit, next);
      if (converted != null) setQuantity(String(converted));
    }
    setUnit(next);
  }

  function submitLog(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setError(null);
    const formData = new FormData();
    formData.set("food_item_id", selected.id);
    formData.set("quantity", quantity);
    formData.set("unit", unit);
    formData.set("meal_label", mealLabel);
    formData.set("log_date", logDate);
    startTransition(async () => {
      try {
        await logFoodItem(formData);
        setSelected(null);
        setQuery("");
        setResults([]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    });
  }

  const amount = Number(quantity);
  const preview = selected && amount > 0 ? scaledFoodNutrition(selected, amount, unit) : null;
  const volumeIsEstimate = selected ? foodUnitSize(selected, unit)?.estimated : false;

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-ink">{t("Scan or search a food")}</p>
        <Button type="button" variant="secondary" onClick={() => setScannerOpen(true)}>
          📷 {t("Scan barcode")}
        </Button>
      </div>

      {error ? <p className="text-sm text-pink">{error}</p> : null}

      {!selected ? (
        <>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search a food by name...")}
          />
          {notFoundMsg ? <p className="text-xs text-gray">{notFoundMsg}</p> : null}
          {searching ? <p className="text-xs text-gray">{t("Searching...")}</p> : null}
          {results.length > 0 ? (
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {results.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => pickItem(item)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm hover:bg-bg"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-ink">
                      {item.name}
                      {item.brand ? <span className="text-gray"> · {item.brand}</span> : null}
                    </span>
                  </span>
                  <Badge tone="gray">{sourceBadge(item, clientId)}</Badge>
                </button>
              ))}
            </div>
          ) : null}
          <Collapsible label={`+ ${t("Add a food we don't have")}`}>
            <AddCustomFoodForm
              locale={locale}
              onSaved={(item) => pickItem(item)}
            />
          </Collapsible>
        </>
      ) : (
        <form onSubmit={submitLog} className="space-y-3 rounded-xl border border-teal/40 bg-teal/5 p-3">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-medium text-ink">
                {selected.name}
                {selected.brand ? <span className="text-gray"> · {selected.brand}</span> : null}
              </p>
              <p className="text-xs text-gray">{foodServingLabel(selected)}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-xs text-gray hover:text-pink"
            >
              {t("Change")}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">
                {t("Amount")}
              </label>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                required
                aria-label={t("Amount")}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">{t("Unit")}</label>
              <Select
                aria-label={t("Unit")}
                value={unit}
                onChange={(e) => changeUnit(e.target.value as FoodUnit)}
              >
                {availableFoodUnits(selected).map((u) => (
                  <option key={u.id} value={u.id}>
                    {t(u.label)}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">{t("Meal")}</label>
              <Input
                value={mealLabel}
                onChange={(e) => setMealLabel(e.target.value)}
                placeholder={t("e.g. Lunch")}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink">{t("Date")}</label>
              <Input type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} required />
            </div>
          </div>
          {volumeIsEstimate ? (
            <p className="text-xs text-gray">
              {t("Estimate: we don't know what this food weighs by volume, so this treats it like water. Grams or ounces will be more accurate.")}
            </p>
          ) : null}
          {preview ? (
            <p className="text-xs text-gray">
              {[
                preview.calories != null ? t("{n} cal", { n: preview.calories }) : null,
                preview.protein_g != null ? t("{n}g protein", { n: preview.protein_g }) : null,
                preview.carbs_g != null ? t("{n}g carbs", { n: preview.carbs_g }) : null,
                preview.fat_g != null ? t("{n}g fat", { n: preview.fat_g }) : null,
              ]
                .filter(Boolean)
                .join(" · ") || t("No macros known for this food yet -- it'll log with no numbers.")}
            </p>
          ) : null}
          <Button type="submit" disabled={isPending || !(amount > 0)} className="w-full">
            {isPending ? t("Saving…") : t("Log it")}
          </Button>
        </form>
      )}

      {scannerOpen ? (
        <BarcodeScanner onDetected={onBarcodeDetected} onClose={() => setScannerOpen(false)} />
      ) : null}
    </Card>
  );
}

function AddCustomFoodForm({
  locale,
  onSaved,
}: {
  locale: Locale;
  onSaved: (item: FoodItem) => void;
}) {
  const t = makeT(locale);
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const form = formRef.current;
    if (!form) return;
    const formData = new FormData(form);
    startTransition(async () => {
      try {
        const item = await addPersonalFoodItem(formData);
        form.reset();
        onSaved(item);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="mt-2 space-y-2">
      <p className="text-xs text-gray">
        {t("Saved just for you -- only you can find this when you search.")}
      </p>
      <Input name="name" placeholder={t("Name")} required />
      <div className="grid grid-cols-2 gap-2">
        <Input name="brand" placeholder={t("Brand (optional)")} />
        <Input name="default_serving_label" placeholder={t("Serving (e.g. 1 scoop, 30 g)")} />
      </div>
      <div className="grid grid-cols-4 gap-2">
        <Input name="calories" type="number" min={0} placeholder={t("Calories")} />
        <Input name="protein_g" type="number" min={0} placeholder={t("Protein (g)")} />
        <Input name="carbs_g" type="number" min={0} placeholder={t("Carbs (g)")} />
        <Input name="fat_g" type="number" min={0} placeholder={t("Fat (g)")} />
      </div>
      {error ? <p className="text-sm text-pink">{error}</p> : null}
      <Button type="submit" variant="secondary" disabled={isPending}>
        {isPending ? t("Saving…") : t("Save food")}
      </Button>
    </form>
  );
}
