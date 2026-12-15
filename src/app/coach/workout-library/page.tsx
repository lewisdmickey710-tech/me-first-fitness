import { createClient } from "@/lib/supabase/server";
import {
  deleteWorkoutLibraryEntry,
  promoteWorkoutLibraryEntryToTrack,
} from "@/app/coach/actions";
import { Badge, Card, Collapsible, EmptyState, Heart, Input, Select } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { PHASES } from "@/lib/constants";
import type { CoachWorkoutTemplate } from "@/lib/types";

type SourceSessionRow = {
  date: string;
  clients: { name: string } | null;
};

export default async function CoachWorkoutLibraryPage() {
  const supabase = await createClient();

  const { data: templates } = (await supabase
    .from("coach_workout_templates")
    .select("*")
    .order("updated_at", { ascending: false })) as { data: CoachWorkoutTemplate[] | null };

  const { data: careProfiles } = (await supabase
    .from("care_profiles")
    .select("id, name")
    .order("name")) as { data: { id: string; name: string }[] | null };

  const sourceSessionIds = [
    ...new Set((templates ?? []).map((t) => t.source_session_id).filter(Boolean)),
  ] as string[];

  const sourceByTemplateId = new Map<string, SourceSessionRow>();
  if (sourceSessionIds.length > 0) {
    const { data: sourceSessions } = (await supabase
      .from("sessions")
      .select("id, date, clients(name)")
      .in("id", sourceSessionIds)) as unknown as {
      data: (SourceSessionRow & { id: string })[] | null;
    };
    const byId = new Map((sourceSessions ?? []).map((s) => [s.id, s]));
    for (const t of templates ?? []) {
      if (t.source_session_id && byId.has(t.source_session_id)) {
        sourceByTemplateId.set(t.id, byId.get(t.source_session_id)!);
      }
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">
          <Heart className="mr-1.5" />
          Workout library
        </h1>
        <p className="mt-1 text-sm text-gray">
          Every named freestyle workout you&apos;ve logged, kept here automatically
          for reuse — name a freestyle session on any client&apos;s Log Session
          form and it lands here, refreshed each time you log that same name
          again.
        </p>
      </div>

      {(templates ?? []).length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          body="Log a freestyle session for a client and give it a name (on the Log Session form) — it&apos;ll show up here automatically."
        />
      ) : (
        <div className="space-y-3">
          {templates!.map((t) => {
            const source = sourceByTemplateId.get(t.id);
            return (
              <Card key={t.id} className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-ink">{t.name}</p>
                    {source ? (
                      <p className="text-xs text-gray">
                        Last logged for {source.clients?.name ?? "a client"} on {source.date}
                      </p>
                    ) : null}
                  </div>
                  <form
                    action={async () => {
                      "use server";
                      await deleteWorkoutLibraryEntry(t.id);
                    }}
                  >
                    <ConfirmButton
                      variant="danger"
                      confirmText={`Remove "${t.name}" from your workout library? This can't be undone.`}
                      className="text-xs"
                    >
                      Remove
                    </ConfirmButton>
                  </form>
                </div>
                <div className="space-y-1">
                  {t.entries.map((e, i) => (
                    <p key={i} className="text-sm text-ink">
                      {e.exercise}
                      {e.sets || e.reps ? (
                        <span className="text-gray">
                          {" "}
                          — {[e.sets && `${e.sets} sets`, e.reps && `${e.reps} reps`]
                            .filter(Boolean)
                            .join(" × ")}
                        </span>
                      ) : null}
                    </p>
                  ))}
                </div>
                <Badge tone="gray">{t.entries.length} exercise{t.entries.length === 1 ? "" : "s"}</Badge>

                {careProfiles && careProfiles.length > 0 ? (
                  <Collapsible label="Push to a track">
                    <form
                      action={promoteWorkoutLibraryEntryToTrack.bind(null, t.id)}
                      className="space-y-2"
                    >
                      <div className="grid grid-cols-3 gap-2">
                        <Select name="care_profile_id" required defaultValue="">
                          <option value="" disabled>
                            Track
                          </option>
                          {careProfiles.map((cp) => (
                            <option key={cp.id} value={cp.id}>
                              {cp.name}
                            </option>
                          ))}
                        </Select>
                        <Select name="phase" required defaultValue="">
                          <option value="" disabled>
                            Phase
                          </option>
                          {PHASES.filter((p) => p.id !== "n/a").map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </Select>
                        <Select name="day_number" required defaultValue="">
                          <option value="" disabled>
                            Day
                          </option>
                          <option value="1">Day 1</option>
                          <option value="2">Day 2</option>
                          <option value="3">Day 3</option>
                        </Select>
                      </div>
                      <Input
                        name="day_label"
                        placeholder="Day label (e.g. Legs & Glutes)"
                        defaultValue={t.name}
                        required
                      />
                      <ConfirmButton
                        variant="secondary"
                        className="text-xs"
                        confirmText={`Push "${t.name}" into that track? This overwrites that day's exercises for every client currently on that track and phase.`}
                      >
                        Push to track
                      </ConfirmButton>
                    </form>
                  </Collapsible>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
