"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { LOCALE_COOKIE, type Locale } from "@/i18n/constants";

interface FieldPrefs {
  livePresence: boolean;
  locationPrecision: "neighborhood" | "city" | "exact";
  joinApprovals: boolean;
  autoTranslate: boolean;
  defaultNav: "google" | "apple";
  joinAlerts: boolean;
  gemAlerts: boolean;
  offlineGems: boolean;
}

const DEFAULT_PREFS: FieldPrefs = {
  livePresence: true,
  locationPrecision: "neighborhood",
  joinApprovals: false,
  autoTranslate: true,
  defaultNav: "google",
  joinAlerts: true,
  gemAlerts: true,
  offlineGems: false,
};

const STORAGE_KEY = "pinsnap.fieldPrefs.v1";

function ToggleSwitch({
  checked,
  onChange,
  tone = "terracotta",
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  tone?: "terracotta" | "sage";
  label: string;
}) {
  const onBg = tone === "sage" ? "bg-verde border-verde" : "bg-magenta border-magenta";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
        checked ? onBg : "border-kraft-line bg-kraft"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export default function SettingsView() {
  const t = useTranslations("Settings");
  const router = useRouter();
  const locale = useLocale() as Locale;
  const { resolvedTheme, setTheme } = useTheme();
  const { user } = useAuth();
  const [, startTransition] = useTransition();

  const [prefs, setPrefs] = useState<FieldPrefs>(() => {
    if (typeof window === "undefined") return DEFAULT_PREFS;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_PREFS;
  });
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [toast, setToast] = useState(false);

  function updatePref<K extends keyof FieldPrefs>(key: K, value: FieldPrefs[K]) {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setToast(true);
    setTimeout(() => setToast(false), 1600);
  }

  function changeLocale(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => {
      router.refresh();
    });
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Top Bar matching setting.png */}
      <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
        <Link
          href="/profile"
          className="text-sm font-medium text-ink-muted transition hover:text-ink"
        >
          {t("backToProfile")}
        </Link>
        <h1 className="font-display flex items-center gap-2 text-lg font-bold text-ink sm:text-xl">
          <span aria-hidden className="text-magenta">
            ⚙
          </span>
          <span>{t("title")}</span>
        </h1>
        <span className="font-typewriter min-w-[70px] text-right text-[11px] font-bold text-verde">
          {toast ? `✓ ${t("savedToast")}` : ""}
        </span>
      </div>

      {/* SECTION 1: PASSPORT & ACCOUNT */}
      <section className="space-y-2.5">
        <h2 className="font-typewriter flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
          <span aria-hidden className="text-magenta">
            🪪
          </span>
          <span>{t("sectionAccount")}</span>
        </h2>

        <div className="archival-sheet overflow-hidden">
          <div className="airmail-stripe" />
          <div className="divide-y divide-dashed divide-border">
            <Link
              href="/profile"
              className="flex items-center justify-between px-5 py-4 text-sm font-semibold text-ink transition hover:bg-surface-2/50"
            >
              <span>{t("editProfile")}</span>
              <span className="text-ink-muted">›</span>
            </Link>

            <div className="flex items-center justify-between px-5 py-4 text-sm">
              <span className="font-semibold text-ink">{t("homeCountry")}</span>
              <span className="text-ink-muted">🇹🇭 Thailand ›</span>
            </div>

            <div className="flex items-center justify-between px-5 py-4 text-sm">
              <span className="font-semibold text-ink">{t("verification")}</span>
              <span className="font-typewriter inline-flex items-center gap-1 rounded-full border border-dashed border-verde bg-verde/10 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-verde">
                ✓ {t("verifiedPill")}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: LIVE RADAR & PRIVACY */}
      <section className="space-y-2.5">
        <h2 className="font-typewriter flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
          <span aria-hidden className="text-magenta">
            📍
          </span>
          <span>{t("sectionPrivacy")}</span>
        </h2>

        <div className="archival-sheet divide-y divide-dashed divide-border">
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-ink">{t("livePresence")}</p>
              <p className="mt-0.5 text-xs text-ink-muted">{t("livePresenceDesc")}</p>
            </div>
            <ToggleSwitch
              checked={prefs.livePresence}
              onChange={(v) => updatePref("livePresence", v)}
              label={t("livePresence")}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <span className="text-sm font-semibold text-ink">
              {t("locationPrecision")}
            </span>
            <select
              value={prefs.locationPrecision}
              onChange={(e) =>
                updatePref(
                  "locationPrecision",
                  e.target.value as FieldPrefs["locationPrecision"],
                )
              }
              className="font-typewriter rounded-full border border-border bg-surface-2 px-3.5 py-1.5 text-xs font-bold text-ink outline-none focus:border-magenta"
            >
              <option value="neighborhood">{t("precisionNeighborhood")}</option>
              <option value="city">{t("precisionCity")}</option>
              <option value="exact">{t("precisionExact")}</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-ink">{t("joinApprovals")}</p>
              <p className="mt-0.5 text-xs text-ink-muted">{t("joinApprovalsDesc")}</p>
            </div>
            <ToggleSwitch
              checked={prefs.joinApprovals}
              onChange={(v) => updatePref("joinApprovals", v)}
              tone="sage"
              label={t("joinApprovals")}
            />
          </div>
        </div>
      </section>

      {/* SECTION 3: LANGUAGE, APPEARANCE & TRAVEL */}
      <section className="space-y-2.5">
        <h2 className="font-typewriter flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
          <span aria-hidden className="text-navy">
            🌐
          </span>
          <span>{t("sectionLanguage")}</span>
        </h2>

        <div className="archival-sheet divide-y divide-dashed divide-border">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-ink">{t("displayLanguage")}</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t("displayLanguageDesc")}
              </p>
            </div>
            <select
              value={locale}
              onChange={(e) => changeLocale(e.target.value as Locale)}
              className="rounded-full border border-border bg-surface-2 px-3.5 py-1.5 text-xs font-semibold text-ink outline-none focus:border-magenta"
            >
              <option value="en">🇬🇧 English</option>
              <option value="th">🇹🇭 ภาษาไทย</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-ink">{t("darkMode")}</p>
              <p className="mt-0.5 text-xs text-ink-muted">{t("darkModeDesc")}</p>
            </div>
            <ToggleSwitch
              checked={isDark}
              onChange={(next) => setTheme(next ? "dark" : "light")}
              label={t("darkMode")}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-ink">{t("autoTranslate")}</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t("autoTranslateDesc")}
              </p>
            </div>
            <ToggleSwitch
              checked={prefs.autoTranslate}
              onChange={(v) => updatePref("autoTranslate", v)}
              label={t("autoTranslate")}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <span className="text-sm font-semibold text-ink">{t("defaultNav")}</span>
            <select
              value={prefs.defaultNav}
              onChange={(e) =>
                updatePref(
                  "defaultNav",
                  e.target.value as FieldPrefs["defaultNav"],
                )
              }
              className="rounded-full border border-border bg-surface-2 px-3.5 py-1.5 text-xs font-semibold text-ink outline-none focus:border-magenta"
            >
              <option value="google">Google Maps</option>
              <option value="apple">Apple Maps</option>
            </select>
          </div>
        </div>
      </section>

      {/* SECTION 4: ALERTS & OFFLINE ACCESS */}
      <section className="space-y-2.5">
        <h2 className="font-typewriter flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
          <span aria-hidden className="text-magenta">
            🔔
          </span>
          <span>{t("sectionAlerts")}</span>
        </h2>

        <div className="archival-sheet divide-y divide-dashed divide-border">
          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="text-sm font-semibold text-ink">{t("joinAlerts")}</span>
            <ToggleSwitch
              checked={prefs.joinAlerts}
              onChange={(v) => updatePref("joinAlerts", v)}
              label={t("joinAlerts")}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <span className="text-sm font-semibold text-ink">{t("gemAlerts")}</span>
            <ToggleSwitch
              checked={prefs.gemAlerts}
              onChange={(v) => updatePref("gemAlerts", v)}
              label={t("gemAlerts")}
            />
          </div>

          <div className="flex items-center justify-between gap-4 px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-ink">{t("offlineGems")}</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t("offlineGemsDesc")}
              </p>
            </div>
            <ToggleSwitch
              checked={prefs.offlineGems}
              onChange={(v) => updatePref("offlineGems", v)}
              tone="sage"
              label={t("offlineGems")}
            />
          </div>
        </div>
      </section>

      {/* Sign Out Button & Version matching setting.png */}
      <div className="pt-2 text-center">
        {user && (
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-xl border-2 border-magenta bg-surface px-8 py-2.5 text-sm font-bold text-magenta transition hover:bg-magenta hover:text-white"
          >
            {t("logOut")}
          </button>
        )}
        <p className="font-typewriter mt-3 text-xs text-ink-muted">
          {t("version")}
        </p>
      </div>
    </div>
  );
}
