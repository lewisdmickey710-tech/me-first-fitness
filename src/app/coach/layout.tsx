import { TopNav } from "@/components/nav";
import { ScrollToTop } from "@/components/scroll-to-top";

export default function CoachLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <TopNav
        title="B.O.S."
        faqHref="/coach/faq"
        settingsHref="/coach/settings"
        links={[
          { href: "/coach/dashboard", label: "Motherboard" },
          { href: "/coach/activity", label: "Activity" },
          { href: "/coach/roster", label: "All Clients" },
          { href: "/coach/digest", label: "Digest" },
          { href: "/coach/schedule", label: "Schedule" },
          { href: "/coach/classes", label: "Classes" },
          { href: "/coach/announce", label: "Announce" },
          { href: "/coach/sign-ons", label: "Sign-ons" },
          { href: "/coach/sliding-scale", label: "Sliding Scale" },
          { href: "/coach/programs", label: "Programs" },
          { href: "/coach/workout-library", label: "Workout Library" },
          { href: "/coach/community", label: "Community" },
          { href: "/coach/back-office", label: "Back Office" },
        ]}
      />
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
      <ScrollToTop />
    </div>
  );
}
