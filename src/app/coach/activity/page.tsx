import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Card, EmptyState } from "@/components/ui";
import { BUSINESS_TIMEZONE } from "@/lib/timezone";

// Fetched per source, per page -- far more than a solo coaching practice
// could generate between two page loads, so the merged top PAGE_SIZE is
// reliably in true chronological order without needing a dedicated
// activity-log table.
const FETCH_PER_SOURCE = 25;
const PAGE_SIZE = 25;

type ActivityKind =
  | "sign_on"
  | "request"
  | "cancellation"
  | "solo_workout"
  | "activity"
  | "checkin"
  | "nutrition";

const KIND_ICON: Record<ActivityKind, string> = {
  sign_on: "🆕",
  request: "📅",
  cancellation: "❌",
  solo_workout: "💪",
  activity: "🏃",
  checkin: "📝",
  nutrition: "🍽️",
};

type ActivityItem = {
  id: string;
  kind: ActivityKind;
  created_at: string;
  href: string;
  title: string;
  body?: string | null;
};

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: BUSINESS_TIMEZONE,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default async function CoachActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ before?: string }>;
}) {
  const { before: beforeParam } = await searchParams;
  // A hair in the future on first load so "just happened" items aren't
  // excluded by a strict less-than against the exact current instant.
  const before = beforeParam ?? new Date(Date.now() + 60_000).toISOString();

  const supabase = await createClient();

  const [
    { data: clients },
    { data: events },
    { data: leads },
    { data: requests },
    { data: cancellations },
    { data: soloSessions },
    { data: activities },
    { data: checkins },
    { data: nutritionLogs },
  ] = await Promise.all([
    supabase.from("clients").select("id, name"),
    supabase.from("coach_events").select("id, title"),
    supabase
      .from("leads")
      .select("id, name, created_at")
      .lt("created_at", before)
      .order("created_at", { ascending: false })
      .limit(FETCH_PER_SOURCE),
    supabase
      .from("requests")
      .select(
        "id, client_id, request_type, preferred_date, preferred_time, reschedule_from_date, event_id, created_at"
      )
      .lt("created_at", before)
      .order("created_at", { ascending: false })
      .limit(FETCH_PER_SOURCE),
    supabase
      .from("session_occurrences")
      .select("id, client_id, occurrence_date, status, created_at")
      .eq("cancelled_by", "client")
      .in("status", ["cancelled", "late_cancelled"])
      .lt("created_at", before)
      .order("created_at", { ascending: false })
      .limit(FETCH_PER_SOURCE),
    supabase
      .from("sessions")
      .select("id, client_id, day_label, date, created_at")
      .eq("logged_by", "client")
      .eq("coached", false)
      .lt("created_at", before)
      .order("created_at", { ascending: false })
      .limit(FETCH_PER_SOURCE),
    supabase
      .from("activities")
      .select("id, client_id, type, date, created_at")
      .eq("logged_by", "client")
      .lt("created_at", before)
      .order("created_at", { ascending: false })
      .limit(FETCH_PER_SOURCE),
    supabase
      .from("checkins")
      .select("id, client_id, date, created_at")
      .eq("logged_by", "client")
      .lt("created_at", before)
      .order("created_at", { ascending: false })
      .limit(FETCH_PER_SOURCE),
    supabase
      .from("client_nutrition_logs")
      .select("id, client_id, meal_label, log_date, created_at")
      .lt("created_at", before)
      .order("created_at", { ascending: false })
      .limit(FETCH_PER_SOURCE),
  ]);

  const clientNameById = new Map((clients ?? []).map((c) => [c.id, c.name as string]));
  const eventTitleById = new Map((events ?? []).map((e) => [e.id, e.title as string]));
  const nameFor = (clientId: string) => clientNameById.get(clientId) ?? "A client";

  const items: ActivityItem[] = [];

  for (const lead of leads ?? []) {
    items.push({
      id: `lead:${lead.id}`,
      kind: "sign_on",
      created_at: lead.created_at,
      href: `/coach/leads/${lead.id}`,
      title: `${lead.name} signed up`,
    });
  }

  for (const r of requests ?? []) {
    const name = nameFor(r.client_id);
    let title: string;
    if (r.request_type === "class_interest") {
      title = `${name} is interested in ${eventTitleById.get(r.event_id ?? "") ?? "an event"}`;
    } else if (r.reschedule_from_date) {
      title = `${name} wants to reschedule`;
    } else if (r.request_type === "checkin_call") {
      title = `${name} requested a check-in call`;
    } else if (r.request_type === "video_session") {
      title = `${name} requested a video session`;
    } else {
      title = `${name} requested a session`;
    }
    const body = r.preferred_date
      ? `${r.preferred_date}${r.preferred_time ? ` at ${r.preferred_time}` : ""}`
      : null;
    items.push({
      id: `request:${r.id}`,
      kind: "request",
      created_at: r.created_at,
      href: `/coach/clients/${r.client_id}?tab=requests`,
      title,
      body,
    });
  }

  for (const c of cancellations ?? []) {
    const name = nameFor(c.client_id);
    items.push({
      id: `cancel:${c.id}`,
      kind: "cancellation",
      created_at: c.created_at,
      href: `/coach/clients/${c.client_id}?tab=attendance`,
      title: `${name} cancelled${c.status === "late_cancelled" ? " (late)" : ""}`,
      body: c.occurrence_date,
    });
  }

  for (const s of soloSessions ?? []) {
    items.push({
      id: `solo:${s.id}`,
      kind: "solo_workout",
      created_at: s.created_at,
      href: `/coach/clients/${s.client_id}?tab=log`,
      title: `${nameFor(s.client_id)} logged a solo workout`,
      body: s.day_label,
    });
  }

  for (const a of activities ?? []) {
    items.push({
      id: `activity:${a.id}`,
      kind: "activity",
      created_at: a.created_at,
      href: `/coach/clients/${a.client_id}?tab=log`,
      title: `${nameFor(a.client_id)} logged an activity`,
      body: a.type,
    });
  }

  for (const ci of checkins ?? []) {
    items.push({
      id: `checkin:${ci.id}`,
      kind: "checkin",
      created_at: ci.created_at,
      href: `/coach/clients/${ci.client_id}?tab=checkins`,
      title: `${nameFor(ci.client_id)} logged a check-in`,
    });
  }

  for (const n of nutritionLogs ?? []) {
    items.push({
      id: `nutrition:${n.id}`,
      kind: "nutrition",
      created_at: n.created_at,
      href: `/coach/clients/${n.client_id}?tab=log`,
      title: `${nameFor(n.client_id)} logged nutrition`,
      body: n.meal_label,
    });
  }

  items.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const fetchedCount =
    (leads?.length ?? 0) +
    (requests?.length ?? 0) +
    (cancellations?.length ?? 0) +
    (soloSessions?.length ?? 0) +
    (activities?.length ?? 0) +
    (checkins?.length ?? 0) +
    (nutritionLogs?.length ?? 0);
  const page = items.slice(0, PAGE_SIZE);
  const oldestShown = page[page.length - 1]?.created_at;
  const hasMore = fetchedCount > PAGE_SIZE && !!oldestShown;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-ink">Activity</h1>
        <p className="mt-1 text-sm text-gray">
          Everything your clients have been up to — sign-ons, bookings and
          cancellations, logged workouts, check-ins, and nutrition — newest
          first.
        </p>
      </div>

      {page.length === 0 ? (
        <EmptyState
          title="No activity yet"
          body="Client activity will show up here as it happens."
        />
      ) : (
        <div className="space-y-2">
          {page.map((item) => (
            <Link key={item.id} href={item.href}>
              <Card className="flex items-start justify-between gap-3 transition hover:border-rose/40">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="text-lg leading-none">{KIND_ICON[item.kind]}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">{item.title}</p>
                    {item.body ? (
                      <p className="mt-0.5 truncate text-xs text-gray">{item.body}</p>
                    ) : null}
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap text-xs text-gray">
                  {formatWhen(item.created_at)}
                </span>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {hasMore ? (
        <p className="text-center">
          <Link
            href={`/coach/activity?before=${encodeURIComponent(oldestShown)}`}
            className="text-sm text-rose hover:underline"
          >
            Load older activity →
          </Link>
        </p>
      ) : null}
    </div>
  );
}
