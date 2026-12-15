import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BackLink } from "@/components/back-link";
import { setLeadStartingPoint } from "@/app/coach/leads/actions";
import { Badge, Button, Card, EmptyState, Heart, Select } from "@/components/ui";
import { IntakeSummary } from "@/components/intake-summary";
import { MovementScreeningSection } from "@/components/movement-screening-section";
import { PHASES, phaseInfo } from "@/lib/constants";
import { suggestStartingPoint } from "@/lib/track-suggestion";
import type {
  CareProfile,
  Lead,
  LeadIntake,
  LeadMovementScreening,
  LeadMovementScreeningResult,
} from "@/lib/types";

export default async function LeadAssessmentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const today = new Date().toISOString().slice(0, 10);

  const supabase = await createClient();

  const { data: lead } = (await supabase
    .from("leads")
    .select("*")
    .eq("id", id)
    .single()) as { data: Lead | null };

  if (!lead) notFound();

  const [{ data: intake }, { data: screenings }, { data: careProfiles }] =
    await Promise.all([
      supabase.from("lead_intake").select("*").eq("lead_id", id).maybeSingle() as unknown as Promise<{
        data: LeadIntake | null;
      }>,
      supabase
        .from("lead_movement_screenings")
        .select("*, lead_movement_screening_results(*)")
        .eq("lead_id", id)
        .order("date", { ascending: false }) as unknown as Promise<{
        data:
          | (LeadMovementScreening & {
              lead_movement_screening_results: LeadMovementScreeningResult[];
            })[]
          | null;
      }>,
      supabase.from("care_profiles").select("*").order("name") as unknown as Promise<{
        data: CareProfile[] | null;
      }>,
    ]);

  const latestScreening = screenings?.[0] ?? null;
  const suggestion = latestScreening
    ? suggestStartingPoint(
        intake,
        latestScreening.lead_movement_screening_results,
        careProfiles ?? []
      )
    : null;

  const currentCareProfile = (careProfiles ?? []).find(
    (cp) => cp.id === lead.preview_care_profile_id
  );

  return (
    <div className="space-y-6">
      <BackLink href={`/coach/leads/${id}`}>← Back to {lead.name}</BackLink>

      <div>
        <h1 className="text-xl font-semibold text-ink">
          <Heart className="mr-1.5" />
          {lead.name}&apos;s assessment
        </h1>
        <p className="mt-0.5 text-sm text-gray">
          Their history, the movement screening, and a starting-point
          suggestion — all in one place for the in-person session.
        </p>
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-gray">
          Intake questionnaire
        </p>
        {!intake?.submitted_at ? (
          <EmptyState
            title="Not submitted yet"
            body="They haven't filled out their intake questionnaire."
          />
        ) : (
          <IntakeSummary intake={intake} />
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-medium text-gray">
          Movement screening
        </p>
        <MovementScreeningSection
          leadId={id}
          screenings={screenings ?? []}
          today={today}
          defaultOpen={!latestScreening}
        />
      </div>

      <Card className="space-y-3">
        <p className="font-medium text-ink">Suggested starting point</p>
        {!suggestion ? (
          <p className="text-sm text-gray">
            Record the movement screening above first — the suggestion is
            based on what you find there.
          </p>
        ) : (
          <>
            <p className="text-sm text-ink">
              <span className="font-medium">{suggestion.careProfileName}</span>
              , starting at{" "}
              <span className="font-medium">{phaseInfo(suggestion.phase).name}</span>
              {suggestion.careProfileId ? null : (
                <Badge tone="gold">No matching track found</Badge>
              )}
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-gray">
              {suggestion.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </>
        )}

        {currentCareProfile ? (
          <p className="text-xs text-gray">
            Currently set: {currentCareProfile.name} (
            {phaseInfo(lead.preview_phase ?? "n/a").name})
          </p>
        ) : null}

        <form
          action={async (formData: FormData) => {
            "use server";
            await setLeadStartingPoint(id, formData);
          }}
          className="space-y-2"
        >
          <Select
            name="care_profile_id"
            required
            defaultValue={suggestion?.careProfileId ?? lead.preview_care_profile_id ?? ""}
          >
            <option value="" disabled>
              — Track —
            </option>
            {(careProfiles ?? []).map((cp) => (
              <option key={cp.id} value={cp.id}>
                {cp.name}
              </option>
            ))}
          </Select>
          <Select
            name="phase"
            required
            defaultValue={suggestion?.phase ?? lead.preview_phase ?? ""}
          >
            <option value="" disabled>
              — Starting phase —
            </option>
            {PHASES.filter((p) => p.id !== "n/a").map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary">
            Confirm starting point
          </Button>
          <p className="text-xs text-gray">
            This sets the default for Test the Waters and for the
            &quot;Convert to client&quot; form on {lead.name}&apos;s page —
            you can still change it there anytime.
          </p>
        </form>
      </Card>
    </div>
  );
}
