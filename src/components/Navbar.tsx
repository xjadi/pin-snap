"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LanguageToggle } from "@/components/LanguageToggle";

export function Navbar() {
  const t = useTranslations("Nav");
  const router = useRouter();
  const { user, loading } = useAuth();
  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState<{
    display_name: string;
    avatar_url: string;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const supabase = createClient();
    supabase
      .from("profiles")
      .select("display_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) setProfile(data);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const activeProfile = user ? profile : null;

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      router.push("/");
      return;
    }
    router.push(`/?q=${encodeURIComponent(q)}`);
  }

  const displayName =
    activeProfile?.display_name ||
    user?.user_metadata?.display_name ||
    user?.email?.split("@")[0] ||
    t("profile");

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase() ?? "")
    .join("") || "PS";

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-paper/95 backdrop-blur-md">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5">
        {/* Brand */}
        <Link href="/" className="group flex shrink-0 items-center gap-2.5">
          <span
            aria-hidden
            className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface text-magenta shadow-xs transition group-hover:-rotate-6"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M16 3l5 5-2 2-1.5-.5L14 13l1.5 5.5-1.5 1.5-4.5-4.5-5 5-1.5-1.5 5-5L3.5 9.5 5 8l5.5 1.5L14 6l-.5-1.5L15.5 3z" />
            </svg>
          </span>
          <div className="leading-none">
            <span className="font-display block text-base font-bold tracking-tight text-ink sm:text-lg">
              Pin<span className="text-magenta">Snap</span>
            </span>
            <span className="font-typewriter block text-[9px] font-bold uppercase tracking-[0.18em] text-ink-muted">
              FIELD JOURNAL
            </span>
          </div>
        </Link>

        {/* Global Search Bar (matching home.png / new-pin.png / Profile.png) */}
        <form
          onSubmit={handleSearchSubmit}
          className="relative hidden max-w-md flex-1 md:block"
        >
          <svg
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="w-full rounded-lg border border-border bg-surface-2/85 py-1.5 pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted/85 outline-none transition focus:border-magenta focus:bg-surface focus:ring-2 focus:ring-magenta/15"
          />
        </form>

        {/* Right Utility Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Link
            href="/users"
            className="hidden rounded-md px-2 py-1.5 text-xs font-medium text-ink-muted transition hover:bg-surface-2 hover:text-ink lg:inline-flex"
          >
            {t("people")}
          </Link>

          {loading ? null : user ? (
            <Link
              href="/profile"
              className="flex items-center gap-2 rounded-full border border-border bg-surface-2/90 py-1 pl-1 pr-3 text-xs font-semibold text-ink transition hover:border-magenta/50 hover:bg-surface"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-navy text-[10px] font-bold text-white">
                {activeProfile?.avatar_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={activeProfile.avatar_url}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </span>
              <span className="hidden max-w-[110px] truncate sm:inline">
                {displayName}
              </span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-magenta px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:opacity-90"
            >
              {t("logIn")}
            </Link>
          )}

          <Link
            href="/settings"
            aria-label={t("settings")}
            title={t("settings")}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-transparent text-ink-muted transition hover:border-border hover:bg-surface-2 hover:text-ink"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </Link>

          <LanguageToggle />
          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}
