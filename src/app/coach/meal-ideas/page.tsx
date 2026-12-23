import { createClient } from "@/lib/supabase/server";
import { BackOfficeTabs } from "@/components/back-office-tabs";
import { MealSuggestionForm } from "@/components/meal-suggestion-form";
import { Card, EmptyState, Heart } from "@/components/ui";
import { distinctIdeas, foodCautions } from "@/lib/meal-suggestions";
import type { Client, ClientIntake, ClientMinorConsent, MealSuggestion } from "@/lib/types";

export default async function MealIdeasPage() {
  const supabase = await createClient();
  const [{ data: clients }, { data: intakes }, { data: consents }, { data: recent }] =
    await Promise.all([
      supabase
        .from("clients")
        .select("id, name, is_test")
        .is("archived_at", null)
        .order("name") as unknown as Promise<{
        data: Pick<Client, "id" | "name" | "is_test">[] | null;
      }>,
      supabase.from("client_intake").select("*") as unknown as Promise<{
        data: ClientIntake[] | null;
      }>,
      supabase.from("client_minor_consent").select("*") as unknown as Promise<{
        data: ClientMinorConsent[] | null;
      }>,
      supabase
        .from("meal_suggestions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200) as unknown as Promise<{ data: MealSuggestion[] | null }>,
    ]);

  const intakeByClient = new Map((intakes ?? []).map((i) => [i.client_id, i]));
  const consentByClient = new Map((consents ?? []).map((c) => [c.client_id, c]));
  const recipients = (clients ?? []).map((c) => ({
    id: c.id,
    name: c.is_test ? `${c.name} (TEST)` : c.name,
    cautions: foodCautions(intakeByClient.get(c.id) ?? null, consentByClient.get(c.id) ?? null),
  }));

  return (
    <div className="space-y-6">
      <BackOfficeTabs active="/coach/meal-ideas" />
      <div>
        <h1 className="text-xl font-semibold text-ink">
          <Heart className="mr-1.5" />
          Meal Ideas
        </h1>
        <p className="mt-1 text-sm text-gray">
          Send one idea to several clients at once. These are optional ideas, not a meal plan.
          To see who tried one, open that client&apos;s Log tab.
        </p>
      </div>
      {recipients.length === 0 ? (
        <EmptyState title="No active clients" body="Add a client first, then send them ideas here." />
      ) : (
        <Card>
          <MealSuggestionForm recipients={recipients} pastIdeas={distinctIdeas(recent ?? [])} />
        </Card>
      )}
    </div>
  );
}
