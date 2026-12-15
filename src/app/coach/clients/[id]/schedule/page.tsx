import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { createClient } from "@/lib/supabase/server";
import { addClientSchedule, removeClientSchedule } from "@/app/coach/actions";
import { Button, Card, EmptyState, Heart, Input, Select } from "@/components/ui";
import { DAY_NAMES, formatSchedule } from "@/lib/schedule";
import { toDateString } from "@/lib/timezone";
import type { Client, ClientSchedule } from "@/lib/types";

export default async function ClientSchedulePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const supabase = await createClient();
  const [{ data: client }, { data: schedules }] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).single() as unknown as Promise<{
      data: Client | null;
    }>,
    supabase
      .from("client_schedules")
      .select("*")
      .eq("client_id", id)
      .eq("active", true)
      .order("day_of_week") as unknown as Promise<{ data: ClientSchedule[] | null }>,
  ]);

  if (!client) notFound();

  const boundAdd = addClientSchedule.bind(null, id);

  return (
    <div className="space-y-6">
      <BackLink href={`/coach/clients/${id}`} />

      <h1 className="text-xl font-semibold text-ink">
        <Heart className="mr-1.5" />
        {client.name}&apos;s weekly schedule
      </h1>
      <p className="text-sm text-gray">
        Set the recurring time(s) this client trains. The app reminds them by
        email the day before each one.
      </p>

      {(schedules ?? []).length === 0 ? (
        <EmptyState
          title="No recurring times yet"
          body="Add a day and time below to start reminding this client automatically."
        />
      ) : (
        <div className="space-y-2">
          {(schedules ?? []).map((s) => (
            <Card key={s.id} className="flex items-center justify-between">
              <div>
                <p className="font-medium text-ink">
                  {formatSchedule(s.day_of_week, s.time_of_day, s.cadence)}
                  {s.duration_minutes !== 60 ? (
                    <span className="ml-2 text-sm font-normal text-rose">
                      {s.duration_minutes} min
                    </span>
                  ) : null}
                </p>
                {s.label ? (
                  <p className="text-sm text-gray">{s.label}</p>
                ) : null}
              </div>
              <form
                action={async () => {
                  "use server";
                  await removeClientSchedule(s.id, id);
                }}
              >
                <Button type="submit" variant="danger">
                  Remove
                </Button>
              </form>
            </Card>
          ))}
        </div>
      )}

      {client.session_mode === "virtual" ? (
        <Card className="border-teal/30 bg-teal/5">
          <p className="text-sm font-medium text-ink">
            This client is virtual — async programming, not a standing slot
          </p>
          <p className="mt-1 text-sm text-gray">
            Virtual clients don&apos;t get a recurring weekly time — their
            program updates on your own cadence instead. If they book a
            video call, that&apos;s handled as a one-off request, not a
            recurring booking. Remove any leftover recurring times above if
            this client used to be in-person.
          </p>
        </Card>
      ) : (
        <Card>
          <form action={boundAdd} className="space-y-4">
            <p className="font-medium text-ink">Add a recurring time</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-ink">
                  Day
                </label>
                <Select name="day_of_week" defaultValue="2">
                  {DAY_NAMES.map((name, i) => (
                    <option key={name} value={i}>
                      {name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-ink">
                  Time
                </label>
                <Input name="time_of_day" type="time" required defaultValue="17:00" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Length
              </label>
              <Select name="duration_minutes" defaultValue="60">
                <option value="60">60 minutes (standard)</option>
                <option value="30">30 minutes (negotiated only)</option>
              </Select>
              <p className="mt-1 text-xs text-gray">
                30 minutes is a backup option for a specific arrangement, not
                something offered by default — only pick it if you&apos;ve
                actually agreed to it with this client.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-ink">
                  Repeats
                </label>
                <Select name="cadence" defaultValue="weekly">
                  <option value="weekly">Every week</option>
                  <option value="biweekly">Every 2 weeks</option>
                  <option value="monthly">Every 4 weeks</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-ink">
                  Starting the week of
                </label>
                <Input
                  name="anchor_date"
                  type="date"
                  defaultValue={toDateString(new Date())}
                />
              </div>
            </div>
            <p className="-mt-2 text-xs text-gray">
              For every 2 or 4 weeks, pick the date of the first session —
              it repeats from there. Ignored for a weekly slot.
            </p>
            <div>
              <label className="mb-1 block text-sm font-medium text-ink">
                Label <span className="font-normal text-gray">(optional)</span>
              </label>
              <Input name="label" placeholder="e.g. In-person, Virtual" />
            </div>
            <Button type="submit">Add time</Button>
          </form>
        </Card>
      )}
    </div>
  );
}
