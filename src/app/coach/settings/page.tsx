import { createClient } from "@/lib/supabase/server";
import { updatePaymentMethods, updateWeatherZip } from "@/app/coach/actions";
import { Button, Card, Heart, Input, Textarea } from "@/components/ui";
import { NotificationToggle } from "@/components/notification-toggle";
import type { BusinessSettings } from "@/lib/types";

export default async function CoachSettingsPage() {
  const supabase = await createClient();
  const { data: settings } = (await supabase
    .from("business_settings")
    .select("*")
    .eq("id", true)
    .maybeSingle()) as { data: BusinessSettings | null };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold text-ink">
        <Heart className="mr-1.5" />
        Settings
      </h1>

      <Card>
        <p className="mb-3 font-medium text-ink">Notifications</p>
        <p className="mb-3 text-sm text-gray">
          Get an instant alert on this device for new requests and other
          things that need you — on top of, not instead of, email.
        </p>
        <NotificationToggle />
      </Card>

      <Card>
        <p className="mb-3 font-medium text-ink">Accepted payment methods</p>
        <p className="mb-4 text-sm text-gray">
          Shown to clients wherever a payment or late fee is due, so they
          have a concrete way to pay instead of just being told to reach
          out.
        </p>
        <form action={updatePaymentMethods} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Cash App cashtag
            </label>
            <Input
              name="cash_app_cashtag"
              defaultValue={settings?.cash_app_cashtag ?? ""}
              placeholder="$YourCashtag"
            />
            <p className="mt-1 text-xs text-gray">
              Just the tag — clients get a direct cash.app link to it.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Zelle
            </label>
            <Input
              name="zelle_info"
              defaultValue={settings?.zelle_info ?? ""}
              placeholder="email@example.com or phone number"
            />
            <p className="mt-1 text-xs text-gray">
              Zelle doesn&apos;t support payment links across banks, so
              this shows as plain text for clients to send to directly.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Cash note{" "}
              <span className="font-normal text-gray">(optional)</span>
            </label>
            <Textarea
              name="cash_note"
              rows={2}
              defaultValue={settings?.cash_note ?? ""}
              placeholder="e.g. In person at your next session"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Google Meet link
            </label>
            <Input
              name="google_meet_link"
              defaultValue={settings?.google_meet_link ?? ""}
              placeholder="https://meet.google.com/..."
            />
            <p className="mt-1 text-xs text-gray">
              Your persistent room link — shown to a client once their
              video session is confirmed, so they can click straight in.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Session address
            </label>
            <Input
              name="session_address"
              defaultValue={settings?.session_address ?? ""}
              placeholder="123 Main St, Suite 4, Your City"
            />
            <p className="mt-1 text-xs text-gray">
              Sent to a client or a lead the moment an in-person session is
              booked or confirmed — never for a video session or check-in
              call, those don&apos;t need it.
            </p>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">
              Location notes{" "}
              <span className="font-normal text-gray">(optional)</span>
            </label>
            <Textarea
              name="session_location_notes"
              rows={2}
              defaultValue={settings?.session_location_notes ?? ""}
              placeholder="e.g. Parking in the back lot, buzz unit 4B"
            />
          </div>
          <Button type="submit">Save</Button>
        </form>
      </Card>

      <Card>
        <p className="mb-3 font-medium text-ink">Weather in your morning digest</p>
        <p className="mb-4 text-sm text-gray">
          Your zip code, so the daily morning push can mention weather worth
          knowing about -- rain/snow likely, or extreme heat/cold. Skipped
          entirely on an unremarkable day, and left blank this stays off.
          Uses the free National Weather Service API, no account needed.
        </p>
        <form action={updateWeatherZip} className="flex items-end gap-2">
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-ink">Zip code</label>
            <Input
              name="weather_zip"
              defaultValue={settings?.weather_zip ?? ""}
              placeholder="e.g. 73034"
              maxLength={5}
            />
          </div>
          <Button type="submit">Save</Button>
        </form>
      </Card>
    </div>
  );
}
