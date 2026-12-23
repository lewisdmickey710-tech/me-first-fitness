import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { updateFoodItem } from "@/app/coach/actions";
import { BackLink } from "@/components/back-link";
import { Button, Card, Heart, Input } from "@/components/ui";
import type { FoodItem } from "@/lib/types";

export default async function EditFoodItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: item } = (await supabase
    .from("food_items")
    .select("*")
    .eq("id", id)
    .single()) as { data: FoodItem | null };
  if (!item) notFound();

  const boundUpdate = updateFoodItem.bind(null, id);

  return (
    <div className="space-y-6">
      <BackLink href="/coach/food-library">← Back to Food Library</BackLink>

      <h1 className="text-xl font-semibold text-ink">
        <Heart className="mr-1.5" />
        Edit food
      </h1>

      <Card>
        <form action={boundUpdate} className="space-y-2">
          <Input name="name" placeholder="Name" required defaultValue={item.name} />
          <div className="grid grid-cols-2 gap-2">
            <Input name="brand" placeholder="Brand (optional)" defaultValue={item.brand ?? ""} />
            <Input
              name="default_serving_label"
              placeholder="Serving (e.g. 1 scoop, 2 pancakes)"
              defaultValue={item.default_serving_label ?? ""}
            />
          </div>
          <div className="grid grid-cols-4 gap-2">
            <Input
              name="calories"
              type="number"
              min={0}
              placeholder="Calories"
              defaultValue={item.calories_per_serving ?? ""}
            />
            <Input
              name="protein_g"
              type="number"
              min={0}
              placeholder="Protein (g)"
              defaultValue={item.protein_g_per_serving ?? ""}
            />
            <Input
              name="carbs_g"
              type="number"
              min={0}
              placeholder="Carbs (g)"
              defaultValue={item.carbs_g_per_serving ?? ""}
            />
            <Input
              name="fat_g"
              type="number"
              min={0}
              placeholder="Fat (g)"
              defaultValue={item.fat_g_per_serving ?? ""}
            />
          </div>
          <Button type="submit">Save</Button>
        </form>
      </Card>
    </div>
  );
}
