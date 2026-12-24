"use client";

import { createClient } from "@/lib/supabase/client";
import { Heart } from "@/components/ui";
import { makeT, type Locale } from "@/lib/i18n";

export function TopNav({
  title,
  links,
  faqHref,
  settingsHref,
  locale,
  tintClassName = "bg-pink/15",
}: {
  title: string;
  links?: { href: string; label: string }[];
  faqHref?: string;
  settingsHref?: string;
  locale?: Locale;
  /** Header wash color -- defaults to the brand pink everyone's always had. */
  tintClassName?: string;
}) {
  const t = makeT(locale);
  return (
    <header className={`border-b border-grayLt ${tintClassName} print:hidden`}>
      {/* Wraps rather than running off the side when the title and buttons
          can't share a line (small phones, longer Spanish labels). */}
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <a href="/" className="shrink-0 font-semibold text-ink">
          <Heart className="mr-1.5" />
          {title}
        </a>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {settingsHref ? (
            <a
              href={settingsHref}
              className="rounded-full bg-white px-2.5 py-1 sm:px-3 text-sm font-medium text-ink shadow-sm hover:bg-rose hover:text-white"
            >
              {t("Settings")}
            </a>
          ) : null}
          {faqHref ? (
            <a
              href={faqHref}
              className="rounded-full bg-white px-2.5 py-1 sm:px-3 text-sm font-medium text-ink shadow-sm hover:bg-rose hover:text-white"
            >
              {/* "Preguntas frecuentes" is too long for a phone header. */}
              {locale === "es" ? "Preguntas" : t("FAQ")}
            </a>
          ) : null}
          <SignOutButton locale={locale} />
        </div>
      </div>
      {links && links.length > 0 ? (
        // A narrow phone screen can't fit every link on one line the way
        // a desktop can -- rather than hiding the whole nav below some
        // breakpoint with nothing to replace it (the previous behavior),
        // this scrolls horizontally on any screen too narrow to show it
        // all at once, so the nav is always reachable.
        <nav className="mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 pb-3">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="shrink-0 rounded-full bg-white px-3 py-1 text-sm font-medium text-ink shadow-sm hover:bg-rose hover:text-white"
            >
              {l.label}
            </a>
          ))}
        </nav>
      ) : null}
    </header>
  );
}

function SignOutButton({ locale }: { locale?: Locale }) {
  const t = makeT(locale);
  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <button
      onClick={handleSignOut}
      className="rounded-full bg-white px-2.5 py-1 sm:px-3 text-sm font-medium text-ink shadow-sm hover:bg-rose hover:text-white"
    >
      {t("Sign out")}
    </button>
  );
}
