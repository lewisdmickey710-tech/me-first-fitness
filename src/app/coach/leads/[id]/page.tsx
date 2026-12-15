import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BackLink } from "@/components/back-link";
import {
  archiveLead,
  confirmLeadAssessment,
  convertLeadToClient,
  deleteLead,
  disableLeadPreview,
  enableLeadPreview,
  markPacketSent,
  setLeadRequestStatus,
} from "@/app/coach/leads/actions";
import {
  Badge,
  Button,
  Card,
  Collapsible,
  EmptyState,
  Heart,
  Input,
  Select,
} from "@/components/ui";
import { PHASES, phaseInfo } from "@/lib/constants";
import { AvailabilityTimeFields } from "@/components/availability-time-fields";
import { IntakeSummary } from "@/components/intake-summary";
import { BUSINESS_TIMEZONE } from "@/lib/timezone";
import type {
  CareProfile,
  CoachAvailability,
  Lead,
  LeadAssessmentRequest,
  LeadIntake,
  LeadMovementScreening,
  LeadMovementScreeningResult,
  LeadPacketRequest,
} from "@/lib/types";

export default async function LeadDetailPage({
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

  const [
    { data: intake },
    { data: requests },
    { data: screenings },
    { data: careProfiles },
    { data: packetRequests },
    { data: availability },
  ] = await Promise.all([
    supabase.from("lead_intake").select("*").eq("lead_id", id).maybeSingle() as unknown as Promise<{
      data: LeadIntake | null;
    }>,
    supabase
      .from("lead_assessment_requests")
      .select("*")
      .eq("lead_id", id)
      .order("created_at", { ascending: false }) as unknown as Promise<{
      data: LeadAssessmentRequest[] | null;
    }>,
    supabase
      .from("lead_movement_screenings")
      .select("*, lead_movement_screening_results(*)")
      .eq("lead_id", id)
      .order("date", { ascending: false }) as unknown as Promise<{
      data: (LeadMovementScreening & {
        lead_movement_screening_results: LeadMovementScreeningResult[];
      })[] | null;
    }>,
    supabase.from("care_profiles").select("*").order("name") as unknown as Promise<{
      data: CareProfile[] | null;
    }>,
    supabase
      .from("lead_packet_requests")
      .select("*")
      .eq("lead_id", id)
      .order("created_at", { ascending: false }) as unknown as Promise<{
      data: LeadPacketRequest[] | null;
    }>,
    supabase.from("coach_availability").select("day_of_week, start_time, end_time") as unknown as Promise<{
      data: Pick<CoachAvailability, "day_of_week" | "start_time" | "end_time">[] | null;
    }>,
  ]);

  const careProfileNameById = new Map((careProfiles ?? []).map((cp) => [cp.id, cp.name]));

  return (
    <div className="space-y-6">
      <BackLink href="/coach/sign-ons">← Back to sign-ons</BackLink>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-ink">
            <Heart className="mr-1.5" />
            {lead.name}
          </h1>
          <p className="text-sm text-gray">
            {lead.email}
            {lead.phone ? ` · ${lead.phone}` : ""}
          </p>
        </div>
        <StatusBadge status={lead.status} />
      </div>

      {lead.status !== "converted" ? (
        <Link
          href={`/coach/leads/${id}/assessment`}
          className="block rounded-xl bg-rose px-4 py-3 text-center text-sm font-medium text-white hover:bg-rose/90"
        >
          Start assessment →
        </Link>
      ) : null}

      {lead.note ? (
        <Card>
          <p className="text-sm font-medium text-gray">
            What they told you up front
          </p>
          <p className="mt-1 text-sm text-ink">{lead.note}</p>
        </Card>
      ) : null}

      <div>
        <p className="mb-2 text-sm font-medium text-gray">
          Assessment request
        </p>
        {!requests || requests.length === 0 ? (
          <EmptyState
            title="No request yet"
            body="They haven't submitted an assessment request."
          />
        ) : (
          <div className="space-y-2">
            {requests.map((r) => (
              <Card key={r.id}>
                <div className="flex items-center justify-between">
                  <p className="font-medium text-ink">
                    {r.status === "confirmed" && r.confirmed_date
                      ? `Confirmed: ${r.confirmed_date}${r.confirmed_time ? ` at ${r.confirmed_time}` : ""}`
                      : `Requested: ${r.preferred_date}${r.preferred_time ? ` at ${r.preferred_time}` : ""}`}
                  </p>
                  <RequestStatusBadge status={r.status} />
                </div>
                {r.status === "confirmed" && r.confirmed_date && r.confirmed_date !== r.preferred_date ? (
                  <p className="mt-0.5 text-xs text-gray">
                    Originally requested {r.preferred_date}
                    {r.preferred_time ? ` at ${r.preferred_time}` : ""}
                  </p>
                ) : null}
                {r.note ? (
                  <p className="mt-1 text-sm text-gray">{r.note}</p>
                ) : null}
                <Collapsible
                  label={r.status === "confirmed" ? "Edit confirmed time" : "Confirm & put on calendar"}
                  labelClassName="mt-3 inline-block text-sm font-medium text-rose"
                  defaultOpen={r.status === "pending" || r.status === "declined"}
                >
                  <form
                    action={async (formData: FormData) => {
                      "use server";
                      await confirmLeadAssessment(r.id, id, formData);
                    }}
                    className="mt-2 space-y-2"
                  >
                    <p className="text-xs text-gray">
                      Enter whatever time you actually agreed on — by text or
                      otherwise — even if it&apos;s different from what they
                      requested, or from a day you already declined. This is
                      what puts it on your calendar.
                    </p>
                    <AvailabilityTimeFields
                      availability={(availability ?? []).map((a) => ({
                        dayOfWeek: a.day_of_week,
                        startTime: a.start_time,
                        endTime: a.end_time,
                      }))}
                      clientTz={BUSINESS_TIMEZONE}
                      defaultDate={r.confirmed_date ?? r.preferred_date}
                      defaultTime={r.confirmed_time ?? r.preferred_time ?? undefined}
                      dateName="confirmed_date"
                      timeName="confirmed_time"
                      timeLabel="Time"
                      required
                      rescheduleLabel="Date"
                    />
                    <Button type="submit">
                      {r.status === "confirmed" ? "Save new time" : "Confirm & put on calendar"}
                    </Button>
                  </form>
                </Collapsible>
                {r.status === "pending" ? (
                  <form
                    action={async () => {
                      "use server";
                      await setLeadRequestStatus(r.id, id, "declined");
                    }}
                    className="mt-2"
                  >
                    <Button type="submit" variant="danger">
                      Decline
                    </Button>
                  </form>
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </div>

      {(packetRequests ?? []).length > 0 ? (
        <div>
          <p className="mb-2 text-sm font-medium text-gray">
            Packet requests
          </p>
          <div className="space-y-2">
            {packetRequests!.map((p) => (
              <Card key={p.id}>
                <div className="flex items-center justify-between">
                  <p className="font-medium text-ink">
                    {careProfileNameById.get(p.care_profile_id) ?? "Unknown track"}
                  </p>
                  <Badge tone={p.status === "paid_and_sent" ? "green" : "gold"}>
                    {p.status === "paid_and_sent" ? "paid & sent" : "pending"}
                  </Badge>
                </div>
                {p.note ? (
                  <p className="mt-1 text-sm text-gray">{p.note}</p>
                ) : null}
                {p.status === "pending" ? (
                  <form
                    action={async () => {
                      "use server";
                      await markPacketSent(p.id, id);
                    }}
                    className="mt-3"
                  >
                    <Button type="submit">Mark paid &amp; email packet</Button>
                  </form>
                ) : null}
              </Card>
            ))}
          </div>
        </div>
      ) : null}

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
        {!screenings || screenings.length === 0 ? (
          <EmptyState
            title="Not screened yet"
            body="Use Start assessment above to run them through the 6 movement patterns."
          />
        ) : (
          <Card>
            <p className="font-medium text-ink">
              Last screened {screenings[0].date}
            </p>
            <p className="mt-1 text-sm text-gray">
              {screenings[0].lead_movement_screening_results.length}/6
              movements recorded
              {screenings.length > 1 ? ` · ${screenings.length} screenings on file` : ""}
            </p>
            <Link
              href={`/coach/leads/${id}/assessment`}
              className="mt-2 inline-block text-sm font-medium text-rose hover:underline"
            >
              View full screening & starting-point suggestion →
            </Link>
          </Card>
        )}
      </div>

      {lead.status !== "converted" ? (
        <Card className={lead.previewing ? "border-teal/30 bg-teal/5" : ""}>
          <p className="font-medium text-ink">
            {lead.previewing ? "🌊 Test the Waters" : "Give them Test the Waters"}
          </p>
          {lead.previewing ? (
            <>
              <p className="mt-1 text-sm text-gray">
                {lead.name.split(" ")[0]} can see Day 1 of{" "}
                {careProfileNameById.get(lead.preview_care_profile_id ?? "") ??
                  "their assigned track"}{" "}
                ({phaseInfo(lead.preview_phase ?? "n/a").name}), with the rest
                of that phase locked until they sign on.
              </p>
              {lead.ready_to_transition ? (
                <p className="mt-2 text-sm font-medium text-teal">
                  💛 They&apos;ve pressed &quot;Unlock Our Partnership&quot; —
                  ready for you to convert them below.
                </p>
              ) : null}
              <form
                action={async () => {
                  "use server";
                  await disableLeadPreview(id);
                }}
                className="mt-3"
              >
                <Button type="submit" variant="ghost">
                  Turn off Test the Waters
                </Button>
              </form>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm text-gray">
                Didn&apos;t sign on right after the free consultation? Give{" "}
                {lead.name.split(" ")[0]} a link to explore a read-only Test
                the Waters profile instead — their dashboard, the wellness
                guide, and Day 1 of a phase you pick, with the rest locked
                until they&apos;re ready.
              </p>
              <form
                action={async (formData: FormData) => {
                  "use server";
                  await enableLeadPreview(formData);
                }}
                className="mt-3 space-y-2"
              >
                <input type="hidden" name="name" value={lead.name} />
                <input type="hidden" name="email" value={lead.email} />
                <input type="hidden" name="phone" value={lead.phone ?? ""} />
                <Select name="care_profile_id" required defaultValue="">
                  <option value="" disabled>
                    — Track —
                  </option>
                  {(careProfiles ?? []).map((cp) => (
                    <option key={cp.id} value={cp.id}>
                      {cp.name}
                    </option>
                  ))}
                </Select>
                <Select name="phase" required defaultValue="">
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
                  Send Test the Waters access
                </Button>
              </form>
            </>
          )}
        </Card>
      ) : null}

      {lead.status !== "converted" ? (
        <Card>
          <p className="font-medium text-ink">Convert to client</p>
          <p className="mt-1 text-sm text-gray">
            Once you&apos;re ready to bring {lead.name.split(" ")[0]} on, set up
            their care profile and schedule here — their login carries over,
            no new account needed.
          </p>
          <form
            action={async (formData: FormData) => {
              "use server";
              await convertLeadToClient(id, formData);
            }}
            className="mt-4 space-y-3"
          >
            <Select
              name="care_profile_id"
              required
              defaultValue={lead.preview_care_profile_id ?? ""}
            >
              <option value="" disabled>
                — Care profile —
              </option>
              {(careProfiles ?? []).map((cp) => (
                <option key={cp.id} value={cp.id}>
                  {cp.name}
                </option>
              ))}
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <Select name="days_per_week" defaultValue="3">
                <option value="1">1 day/week</option>
                <option value="2">2 days/week</option>
                <option value="3">3 days/week</option>
                <option value="4">4 days/week</option>
                <option value="5">5 days/week</option>
                <option value="6">6 days/week</option>
              </Select>
              <Select name="session_mode" defaultValue="in_person">
                <option value="in_person">In-person</option>
                <option value="virtual">Virtual (async programming)</option>
              </Select>
            </div>
            <Input
              name="sessions_allotted"
              type="number"
              min="0"
              placeholder="Sessions allotted (optional)"
            />
            <Button type="submit">Convert to client</Button>
          </form>
        </Card>
      ) : null}

      <div className="flex gap-2">
        {lead.status === "new" ? (
          <form
            action={async () => {
              "use server";
              await archiveLead(id);
            }}
          >
            <Button type="submit" variant="ghost">
              Archive this lead
            </Button>
          </form>
        ) : null}
        <form
          action={async () => {
            "use server";
            await deleteLead(id);
          }}
        >
          <Button type="submit" variant="danger">
            Delete this lead
          </Button>
        </form>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: Lead["status"] }) {
  const tone =
    status === "converted" ? "green" : status === "archived" ? "gray" : "gold";
  return <Badge tone={tone}>{status}</Badge>;
}

function RequestStatusBadge({
  status,
}: {
  status: LeadAssessmentRequest["status"];
}) {
  const tone =
    status === "confirmed" ? "green" : status === "declined" ? "pink" : "gold";
  return <Badge tone={tone}>{status}</Badge>;
}
