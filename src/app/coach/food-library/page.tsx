import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { addSharedFoodItem, deleteFoodItem } from "@/app/coach/actions";
import { BackOfficeTabs } from "@/components/back-office-tabs";
import { ConfirmButton } from "@/components/confirm-button";
import { Badge, Button, Card, EmptyState, Heart, Input } from "@/components/ui";
import type { FoodItem } from "@/lib/types";

export default async function FoodLibraryPage() {
  const supabase = await createClient();
  const { data: items } = (await supabase
    .from("food_items")
    .select("*")
    .eq("is_shared", true)
    .order("name")) as { data: FoodItem[] | null };

  const customItems = (items ?? []).filter((i) => i.source === "custom");
  const cachedItems = (items ?? []).filter((i) => i.source !== "custom");

  return (
    <div className="space-y-6">
      <BackOfficeTabs active="/coach/food-library" />

      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-ink">
          <Heart className="mr-1.5" />
          Food Library
        </h1>
      </div>
      <p className="text-sm text-gray">
        Custom foods you add here are visible to every client when they log
        nutrition. Foods clients scan or search also get cached below the
        first time anyone looks them up, so repeat lookups stay instant.
      </p>

      <Card className="space-y-3">
        <p className="text-sm font-medium text-ink">Add a custom food</p>
        <form action={addSharedFoodItem} className="space-y-2">
          <Input name="name" placeholder="Name" required />
          <div className="grid grid-cols-2 gap-2">
            <Input name="brand" placeholder="Brand (optional)" />
            <Input name="default_serving_label" placeholder="Serving (e.g. 1 scoop, 2 pancakes)" />
          </div>
          <div className="grid grid-cols-4 gap-2">
            <Input name="calories" type="number" min={0} placeholder="Calories" />
            <Input name="protein_g" type="number" min={0} placeholder="Protein (g)" />
            <Input name="carbs_g" type="number" min={0} placeholder="Carbs (g)" />
            <Input name="fat_g" type="number" min={0} placeholder="Fat (g)" />
          </div>
          <p className="text-xs text-gray">
            Enter the macros for whatever that one serving is -- however you
            know it (a label, a recipe calculator, a guess).
          </p>
          <Button type="submit" variant="secondary">
            Add to library
          </Button>
        </form>
      </Card>

      <div>
        <p className="mb-2 text-sm font-medium text-gray">
          Your custom foods ({customItems.length})
        </p>
        {customItems.length === 0 ? (
          <EmptyState
            title="Nothing custom yet"
            body="Add your go-to meal-prep recipes or shakes above so every client can find and log them."
          />
        ) : (
          <div className="space-y-2">
            {customItems.map((item) => (
              <Card key={item.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-ink">
                    {item.name}
                    {item.brand ? <span className="text-gray"> · {item.brand}</span> : null}
                  </p>
                  <p className="text-xs text-gray">
                    {item.default_serving_label ?? "1 serving"} —{" "}
                    {[
                      item.calories_per_serving != null ? `${item.calories_per_serving} cal` : null,
                      item.protein_g_per_serving != null ? `${item.protein_g_per_serving}g protein` : null,
                      item.carbs_g_per_serving != null ? `${item.carbs_g_per_serving}g carbs` : null,
                      item.fat_g_per_serving != null ? `${item.fat_g_per_serving}g fat` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "no macros entered"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Link href={`/coach/food-library/${item.id}`} className="text-sm text-gray hover:text-ink">
                    Edit
                  </Link>
                  <form action={deleteFoodItem.bind(null, item.id)}>
                    <ConfirmButton
                      confirmText={`Remove "${item.name}" from the library?`}
                      variant="ghost"
                      className="text-xs text-pink"
                    >
                      Delete
                    </ConfirmButton>
                  </form>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-gray">
          Cached from barcode scans/searches ({cachedItems.length})
        </p>
        {cachedItems.length === 0 ? (
          <p className="text-xs text-gray">Nothing cached yet.</p>
        ) : (
          <div className="space-y-2">
            {cachedItems.map((item) => (
              <Card key={item.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-ink">
                    {item.name}
                    {item.brand ? <span className="text-gray"> · {item.brand}</span> : null}
                  </p>
                  <p className="text-xs text-gray">
                    per 100g —{" "}
                    {[
                      item.calories_per_100g != null ? `${item.calories_per_100g} cal` : null,
                      item.protein_g_per_100g != null ? `${item.protein_g_per_100g}g protein` : null,
                      item.carbs_g_per_100g != null ? `${item.carbs_g_per_100g}g carbs` : null,
                      item.fat_g_per_100g != null ? `${item.fat_g_per_100g}g fat` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "no macros known"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone="gray">{item.source === "openfoodfacts" ? "Open Food Facts" : "USDA"}</Badge>
                  <form action={deleteFoodItem.bind(null, item.id)}>
                    <ConfirmButton
                      confirmText={`Remove "${item.name}" from the cache? It'll just get re-cached next time someone looks it up.`}
                      variant="ghost"
                      className="text-xs text-pink"
                    >
                      Delete
                    </ConfirmButton>
                  </form>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
