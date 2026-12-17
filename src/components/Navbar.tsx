"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { createClient } from "@/lib/supabase/client";
import { SearchIcon, SettingsIcon } from "@/components/FieldIcons";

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

  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part: string) => part[0]?.toUpperCase() ?? "")
      .join("") || "PS";

  return (
    <header className="sticky top-0 z-30 border-b border-outline bg-surface-page/95 px-gutter-md py-gutter-sm backdrop-blur-sm md:px-gutter-lg">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-gutter-md">
        {/* Left Brand Mark */}
        <Link
          href="/"
          className="group flex shrink-0 items-center gap-gutter-sm rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/pinsnap-logo.png"
            alt="PinSnap logo"
            className="h-9 w-9 shrink-0 -translate-y-0.5 object-contain transition-transform duration-[120ms] group-hover:-rotate-6"
          />
          <div className="flex flex-col">
            <span className="font-headline text-title-lg leading-none text-on-surface">
              PinSnap
            </span>
            <span className="mt-0.5 font-label text-label-sm uppercase tracking-wider text-on-surface-variant">
              FIELD JOURNAL
            </span>
          </div>
        </Link>

        {/* Center Search Bar */}
        <div className="mx-auto hidden max-w-md flex-1 sm:flex">
          <form
            role="search"
            onSubmit={handleSearchSubmit}
            className="relative flex w-full items-center rounded-[10px] border border-outline bg-surface-container-low px-gutter-md py-gutter-sm transition-colors duration-[120ms] focus-within:border-primary focus-within:ring-1 focus-within:ring-primary"
          >
            <SearchIcon className="mr-gutter-sm h-[18px] w-[18px] shrink-0 text-on-surface-variant" />
            <input
              id="home-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t("searchPlaceholder")}
              placeholder={t("searchPlaceholder")}
              className="w-full border-0 bg-transparent p-0 text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-0"
            />
          </form>
        </div>

        {/* Right Signed-In Traveler Controls */}
        <div className="flex shrink-0 items-center gap-gutter-sm">
          {loading ? null : user ? (
            <Link
              href="/profile"
              className="inline-flex items-center gap-gutter-sm rounded-full border border-outline bg-surface-container-low py-1 pl-1.5 pr-gutter-md transition-colors duration-[120ms] hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary font-label text-label-sm text-on-secondary">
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
              <span className="hidden max-w-[120px] truncate font-title text-title-sm text-on-surface md:inline">
                {displayName}
              </span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-[10px] bg-primary px-gutter-md py-1.5 font-title text-title-sm text-on-primary shadow-[0_2px_0_#680200] transition-opacity duration-[120ms] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("logIn")}
            </Link>
          )}

          <Link
            href="/settings"
            aria-label={t("settings")}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-on-surface transition-colors duration-[120ms] ease-out hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <SettingsIcon className="h-[22px] w-[22px]" />
          </Link>
        </div>
      </div>
    </header>
  );
}
