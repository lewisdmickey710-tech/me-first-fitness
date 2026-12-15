import { addMovementScreening } from "@/app/coach/leads/actions";
import { Button, Card, Collapsible, Input, Select, Textarea } from "@/components/ui";
import type {
  LeadMovementScreening,
  LeadMovementScreeningResult,
  MovementName,
} from "@/lib/types";

export const MOVEMENT_GUIDE: Record<
  MovementName,
  { label: string; imbalance: string; regress: string; progress: string }
> = {
  squat: {
    label: "Squat",
    imbalance: "Knee valgus, heels rising, forward lean",
    regress: "Box Squat, Wall Sit",
    progress: "Goblet Squat, Front/Back Squat",
  },
  deadlift_hinge: {
    label: "Deadlift / Hinge",
    imbalance: "Rounded low back, hamstring tightness, quad-dominant hinge",
    regress: "Hip Hinge w/ Dowel, Cable Pull-Through",
    progress: "Single-Leg RDL, Barbell RDL",
  },
  lunge: {
    label: "Lunge",
    imbalance: "Knee caving in, trunk lean, hip drop on standing leg",
    regress: "Assisted Split Squat, Static Split Squat",
    progress: "Walking Lunge, Bulgarian Split Squat",
  },
  push_up: {
    label: "Push-Up",
    imbalance: "Hip sag, shoulder shrug, limited ROM",
    regress: "Wall Push-Up, Incline Push-Up",
    progress: "Full Push-Up w/ Tempo, Deficit/Weighted",
  },
  plank: {
    label: "Plank",
    imbalance: "Hip hike/sag, breath holding, neck strain",
    regress: "Incline Plank, Knee Plank",
    progress: "Shoulder Taps, Weighted Plank",
  },
  row: {
    label: "Row",
    imbalance: "Trunk rotation, shrugging instead of retracting",
    regress: "Band Row (seated), Inverted Row",
    progress: "Single-Arm Row, Barbell Bent-Over Row",
  },
};
export const MOVEMENT_ORDER: MovementName[] = [
  "squat",
  "deadlift_hinge",
  "lunge",
  "push_up",
  "plank",
  "row",
];

type ScreeningWithResults = LeadMovementScreening & {
  lead_movement_screening_results: LeadMovementScreeningResult[];
};

// The full screening history + the "record one now" form -- shared between
// the lead's profile page (read-only history) and the dedicated assessment
// page (where this form actually gets filled out live, in session).
export function MovementScreeningSection({
  leadId,
  screenings,
  today,
  defaultOpen = false,
}: {
  leadId: string;
  screenings: ScreeningWithResults[];
  today: string;
  defaultOpen?: boolean;
}) {
  return (
    <div>
      {screenings.map((s) => (
        <Card key={s.id} className="mb-3">
          <p className="font-medium text-ink">{s.date}</p>
          <div className="mt-2 space-y-1 text-sm">
            {MOVEMENT_ORDER.map((m) => {
              const result = s.lead_movement_screening_results.find(
                (r) => r.movement === m
              );
              if (!result) return null;
              return (
                <p key={m} className="text-ink">
                  <span className="font-medium">{MOVEMENT_GUIDE[m].label}:</span>{" "}
                  {result.score ?? "—"}/3
                  {result.pain ? " · pain" : ""}
                  {result.plan ? ` · ${result.plan}` : ""}
                  {result.notes ? ` — ${result.notes}` : ""}
                </p>
              );
            })}
          </div>
          {s.modifications_observations ? (
            <p className="mt-2 text-sm text-gray">
              {s.modifications_observations}
            </p>
          ) : null}
          {s.coach_notes ? (
            <p className="mt-1 text-sm text-ink">{s.coach_notes}</p>
          ) : null}
        </Card>
      ))}

      <Collapsible label="+ Record a movement screening" defaultOpen={defaultOpen}>
        <Card className="mt-2">
          <form
            action={async (formData: FormData) => {
              "use server";
              await addMovementScreening(leadId, formData);
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Date
              </label>
              <Input name="date" type="date" required defaultValue={today} />
            </div>

            <p className="text-xs text-gray">
              Scoring: 3 = no compensation · 2 = minor · 1 = cannot perform ·
              0 = pain present
            </p>

            {MOVEMENT_ORDER.map((m) => {
              const guide = MOVEMENT_GUIDE[m];
              return (
                <div key={m} className="rounded-xl border border-grayLt p-3">
                  <p className="font-medium text-ink">{guide.label}</p>
                  <p className="mt-0.5 text-xs text-gray">
                    Common imbalance: {guide.imbalance}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Select name={`${m}_score`} defaultValue="">
                      <option value="">Score</option>
                      <option value="0">0</option>
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                    </Select>
                    <label className="flex items-center gap-2 rounded-xl border border-grayLt px-3 py-2 text-sm text-ink">
                      <input
                        type="checkbox"
                        name={`${m}_pain`}
                        className="h-4 w-4 rounded border-grayLt text-rose"
                      />
                      Pain
                    </label>
                    <Select name={`${m}_plan`} defaultValue="">
                      <option value="">Plan</option>
                      <option value="regress">Regress</option>
                      <option value="maintain">Maintain</option>
                      <option value="progress">Progress</option>
                    </Select>
                    <Input name={`${m}_notes`} placeholder="Notes" />
                  </div>
                  <p className="mt-2 text-xs text-gray">
                    Regress to: {guide.regress} · Progress to: {guide.progress}
                  </p>
                </div>
              );
            })}

            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Modifications / observations from today
              </label>
              <Textarea name="modifications_observations" rows={2} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Coach notes
              </label>
              <Textarea name="coach_notes" rows={3} />
            </div>

            <Button type="submit">Save screening</Button>
          </form>
        </Card>
      </Collapsible>
    </div>
  );
}
