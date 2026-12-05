"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import MapView from "@/components/MapView";
import { createClient } from "@/lib/supabase/client";
import { reverseGeocode, searchPlace, type GeocodeResult } from "@/lib/geocode";
import {
  BILL_STYLE_PRESETS,
  COST_TAG_PRESETS,
  CURRENCY_OPTIONS,
  MEETUP_VIBES,
  MEETUP_WELCOME_TAG_PRESETS,
  SHARE_COST_CATEGORIES,
  SHARE_SAFETY_TAG_PRESETS,
  calculateCostPerPerson,
  currencySymbol,
  formatCurrencyAmount,
  todayLocalYmd,
  type BillStyleId,
  type CostTagId,
  type CurrencyCode,
  type JoinMePost,
  type JoinMePostType,
  type MeetupVibeId,
  type ShareCostCategoryId,
  type WelcomeTagId,
} from "@/lib/joinMe";
import { insertJoinMePost, updateJoinMePost } from "@/lib/joinMeQueries";

export interface JoinMeComposerProps {
  existingPosts?: JoinMePost[];
  initialPost?: JoinMePost;
  initialMode?: JoinMePostType;
  initialCoords?: { lat: number; lng: number; city?: string; country?: string };
  locale?: string;
  onSaved?: (post: JoinMePost) => void;
  onCancel?: () => void;
}

function EnThFlags() {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      <svg className="h-3 w-4 shrink-0 rounded-[2px] border border-border" viewBox="0 0 24 16">
        <rect width="24" height="16" fill="#FFFFFF" />
        <rect y="0" width="24" height="2" fill="#B22234" />
        <rect y="4" width="24" height="2" fill="#B22234" />
        <rect y="8" width="24" height="2" fill="#B22234" />
        <rect y="12" width="24" height="2" fill="#B22234" />
        <rect width="10" height="8" fill="#3C3B6E" />
      </svg>
      <svg className="h-3 w-4 shrink-0 rounded-[2px] border border-border" viewBox="0 0 24 16">
        <rect width="24" height="16" fill="#A51931" />
        <rect y="2.6" width="24" height="10.8" fill="#F4F5F8" />
        <rect y="5.2" width="24" height="5.6" fill="#2D2A4A" />
      </svg>
    </span>
  );
}

function PushPinIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
    </svg>
  );
}

function PaymentsIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <circle cx="12" cy="12" r="3" />
      <path d="M6 12h.01M18 12h.01" />
    </svg>
  );
}

function MeetupIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M8 22h8" />
      <path d="M12 11v11" />
      <path d="m19 3-7 8-7-8Z" />
    </svg>
  );
}

function CalculatorIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <path d="M8 6h8" />
      <path d="M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" />
    </svg>
  );
}

export function JoinMeComposer({
  existingPosts = [],
  initialPost,
  initialMode,
  initialCoords,
  locale = "en",
  onSaved,
  onCancel,
}: JoinMeComposerProps) {
  const t = useTranslations();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const formId = useId();
  const isEditing = Boolean(initialPost);

  const resolvedInitialMode: JoinMePostType =
    initialPost?.post_type ?? initialMode ?? "share_cost";

  const [mode, setMode] = useState<JoinMePostType>(resolvedInitialMode);
  const [category, setCategory] = useState<ShareCostCategoryId>(
    (initialPost?.category as ShareCostCategoryId) || "boat_ferry",
  );
  const [vibe, setVibe] = useState<MeetupVibeId>(
    (initialPost?.vibe as MeetupVibeId) || "party_drinks",
  );
  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [city, setCity] = useState(initialPost?.city ?? initialCoords?.city ?? "");
  const [country, setCountry] = useState(
    initialPost?.country ?? initialCoords?.country ?? "",
  );
  const [meetingPoint, setMeetingPoint] = useState(
    initialPost?.meeting_point ?? "",
  );
  const [destination, setDestination] = useState(initialPost?.destination ?? "");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    initialPost
      ? { lat: initialPost.lat, lng: initialPost.lng }
      : initialCoords
        ? { lat: initialCoords.lat, lng: initialCoords.lng }
        : null,
  );
  const [startDate, setStartDate] = useState(
    initialPost?.start_date ?? todayLocalYmd(),
  );
  const [endDate, setEndDate] = useState(initialPost?.end_date ?? "");
  const [scheduleNote, setScheduleNote] = useState(
    initialPost?.schedule_note ?? "",
  );
  const [details, setDetails] = useState(initialPost?.details ?? "");

  // Cost-Split Calculator state
  const [totalCost, setTotalCost] = useState<string>(
    initialPost?.total_cost != null ? String(initialPost.total_cost) : "3900",
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    (initialPost?.currency as CurrencyCode) || "THB",
  );
  const [maxSpots, setMaxSpots] = useState<string>(
    initialPost?.max_spots != null ? String(initialPost.max_spots) : "6",
  );
  const [costTags, setCostTags] = useState<CostTagId[]>(
    initialPost?.cost_tags?.length
      ? (initialPost.cost_tags as CostTagId[])
      : ["fuel_included"],
  );

  // Bill style, safety / welcome tags & live switches
  const [billStyle, setBillStyle] = useState<BillStyleId>(
    (initialPost?.bill_style as BillStyleId) ||
      (resolvedInitialMode === "share_cost" ? "even_split" : "pay_own"),
  );
  const [welcomeTags, setWelcomeTags] = useState<WelcomeTagId[]>(
    initialPost?.welcome_tags?.length
      ? (initialPost.welcome_tags as WelcomeTagId[])
      : resolvedInitialMode === "share_cost"
        ? ["non_smoking"]
        : ["solo_welcome"],
  );
  const [isLiveNow, setIsLiveNow] = useState<boolean>(
    initialPost?.is_live_now ?? false,
  );
  // Note: For Share Cost, Stitch template has "Require Host Approval before joining" (instant_join = false when approval required).
  // For Meetup, Stitch template has "Allow Instant Join" (instant_join = true).
  const [instantJoin, setInstantJoin] = useState<boolean>(
    initialPost?.instant_join ?? (resolvedInitialMode === "meetup"),
  );
  const [liveChatEnabled, setLiveChatEnabled] = useState<boolean>(
    initialPost?.live_chat_enabled ?? true,
  );

  const [reverseLoading, setReverseLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Place search state
  const [query, setQuery] = useState(
    initialPost?.city ?? initialCoords?.city ?? "",
  );
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [flyTo, setFlyTo] = useState<{
    center: [number, number];
    zoom?: number;
    nonce: number;
  } | null>(null);
  const flyNonceRef = useRef(0);

  useEffect(() => {
    const q = query.trim();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (q.length < 2) {
      timer = setTimeout(() => {
        if (cancelled) return;
        setResults([]);
        setShowDropdown(false);
      }, 0);
    } else {
      timer = setTimeout(async () => {
        if (cancelled) return;
        setSearching(true);
        const r = await searchPlace(q);
        if (cancelled) return;
        setResults(r);
        setShowDropdown(true);
        setSearching(false);
      }, 400);
    }
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (!searchBoxRef.current) return;
      if (!searchBoxRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function handleModeSwitch(nextMode: JoinMePostType) {
    setMode(nextMode);
    if (!isEditing) {
      if (nextMode === "share_cost") {
        if (billStyle === "pay_own") setBillStyle("even_split");
      } else {
        if (billStyle === "even_split") setBillStyle("pay_own");
        if (welcomeTags.length === 1 && welcomeTags[0] === "non_smoking") {
          setWelcomeTags(["solo_welcome"]);
        }
      }
    }
  }

  function toggleCostTag(id: CostTagId) {
    setCostTags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleWelcomeTag(id: WelcomeTagId) {
    setWelcomeTags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function pickResult(r: GeocodeResult) {
    setShowDropdown(false);
    const shortName = r.city || r.displayName.split(",")[0];
    setQuery(shortName);
    setCity(shortName);
    setCountry(r.country);
    if (!meetingPoint.trim()) {
      setMeetingPoint(r.displayName.split(",").slice(0, 2).join(", ").trim());
    }
    setCoords({ lat: r.lat, lng: r.lng });
    setError(null);
    flyNonceRef.current += 1;
    setFlyTo({ center: [r.lng, r.lat], zoom: 12, nonce: flyNonceRef.current });
  }

  async function handleMapClick(lng: number, lat: number) {
    setError(null);
    setCoords({ lat, lng });
    setReverseLoading(true);
    const place = await reverseGeocode(lat, lng);
    setReverseLoading(false);
    if (place.city) {
      setCity(place.city);
      setQuery(place.city);
    }
    if (place.country) {
      setCountry(place.country);
    }
  }

  function handleCancelClick() {
    if (onCancel) {
      onCancel();
    } else {
      router.push("/join-me");
    }
  }

  // Live cost-split calculation
  const parsedTotalCost = useMemo(() => {
    const n = parseFloat(totalCost);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [totalCost]);

  const parsedMaxSpots = useMemo(() => {
    const n = parseInt(maxSpots, 10);
    return Number.isFinite(n) && n >= 2 ? Math.min(50, n) : null;
  }, [maxSpots]);

  const perPersonSplit = useMemo(
    () => calculateCostPerPerson(parsedTotalCost, parsedMaxSpots),
    [parsedTotalCost, parsedMaxSpots],
  );

  const openSpotsPreview = parsedMaxSpots ? Math.max(1, parsedMaxSpots - 1) : 1;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!coords) {
      setError(t("JoinMe.errPickLocation"));
      return;
    }
    if (!title.trim() || !city.trim() || !startDate) {
      setError(t("JoinMe.errMissingFields"));
      return;
    }
    if (endDate && endDate < startDate) {
      setError(t("JoinMe.errEndBeforeStart"));
      return;
    }

    setSaving(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSaving(false);
      setError(t("JoinMe.signInToPost"));
      return;
    }

    const input = {
      post_type: mode,
      category: mode === "share_cost" ? category : "",
      vibe: mode === "meetup" ? vibe : "",
      title: title.trim(),
      city: city.trim(),
      country: country.trim(),
      meeting_point: meetingPoint.trim(),
      destination: destination.trim(),
      lat: coords.lat,
      lng: coords.lng,
      start_date: startDate,
      end_date: endDate || null,
      schedule_note: scheduleNote.trim(),
      details: details.trim(),
      total_cost: mode === "share_cost" ? parsedTotalCost : null,
      currency,
      max_spots: parsedMaxSpots,
      cost_tags: mode === "share_cost" ? costTags : [],
      bill_style: billStyle,
      welcome_tags: welcomeTags,
      is_live_now: isLiveNow,
      instant_join: instantJoin,
      live_chat_enabled: liveChatEnabled,
    };

    if (isEditing && initialPost) {
      const { post, error: updateErr } = await updateJoinMePost(
        supabase,
        initialPost,
        input,
      );
      setSaving(false);
      if (updateErr || !post) {
        setError(t("JoinMe.errSaveFailed"));
        return;
      }
      if (onSaved) {
        onSaved(post);
      } else {
        router.push(`/join-me/${post.id}`);
        router.refresh();
      }
      return;
    }

    const { post, error: insertErr } = await insertJoinMePost(
      supabase,
      user.id,
      input,
      t("Fallback.pinner"),
    );

    setSaving(false);
    if (insertErr || !post) {
      setError(t("JoinMe.errSaveFailed"));
      return;
    }

    if (onSaved) {
      onSaved(post);
    } else {
      router.push(`/join-me/${post.id}`);
      router.refresh();
    }
  }

  const activeSafetyPresets =
    mode === "share_cost" ? SHARE_SAFETY_TAG_PRESETS : MEETUP_WELCOME_TAG_PRESETS;
  const requireHostApproval = !instantJoin;

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-md">
      {/* Top Field-Journal Header Bar (matches pinsnap_create_trip_share_meetup_1) */}
      <div className="sticky top-0 z-20 border-b border-border bg-surface/95 px-3 py-2.5 backdrop-blur-xs sm:px-5">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Cancel */}
          <button
            type="button"
            onClick={handleCancelClick}
            disabled={saving}
            className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-50"
          >
            {t("JoinMe.cancel")}
          </button>

          {/* Center: Vintage Folder Mode Switcher Tabs */}
          <div
            role="tablist"
            aria-label={t("JoinMe.composerTitle")}
            className="inline-flex min-w-0 items-center gap-1 rounded-lg border border-border bg-surface-2 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "share_cost"}
              onClick={() => handleModeSwitch("share_cost")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition sm:px-3.5 ${
                mode === "share_cost"
                  ? "bg-magenta text-white shadow-xs"
                  : "bg-surface text-ink hover:bg-kraft/50"
              }`}
            >
              <PaymentsIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{t("JoinMe.modeShareCost")}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "meetup"}
              onClick={() => handleModeSwitch("meetup")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition sm:px-3.5 ${
                mode === "meetup"
                  ? "bg-verde text-white shadow-xs"
                  : "bg-surface text-ink hover:bg-kraft/50"
              }`}
            >
              <MeetupIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{t("JoinMe.modeMeetup")}</span>
            </button>
          </div>

          {/* Right: Primary Dark Espresso "Pin to Map" */}
          <button
            type="submit"
            form={formId}
            disabled={saving}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-bold whitespace-nowrap text-surface shadow-sm transition hover:opacity-90 active:translate-y-0.5 disabled:opacity-60 sm:px-4"
          >
            <PushPinIcon className="h-3.5 w-3.5 shrink-0" />
            <span>
              {saving
                ? isEditing
                  ? t("JoinMe.saving")
                  : t("JoinMe.publishing")
                : isEditing
                  ? t("JoinMe.saveChanges")
                  : mode === "share_cost"
                    ? t("JoinMe.pinToMap")
                    : t("JoinMe.pinMeetup")}
            </span>
          </button>
        </div>
      </div>

      {/* Top Airmail Striped Border */}
      <div className="airmail-stripe" aria-hidden="true" />

      {/* Postcard Dispatch Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-border bg-surface px-4 py-3.5 sm:px-6">
        <div className="space-y-0.5">
          <p className="font-typewriter text-[11px] font-bold uppercase tracking-[0.14em] text-magenta">
            {mode === "share_cost"
              ? t("JoinMe.kickerShareCost")
              : t("JoinMe.kickerMeetup")}
          </p>
          <p className="text-xs text-ink-muted">
            {mode === "share_cost"
              ? t("JoinMe.subtextShareCost")
              : t("JoinMe.subtextMeetup")}
          </p>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1.5 rounded border border-dashed border-border bg-surface-2 px-2.5 py-1">
          <span
            className={`h-2 w-2 rounded-full ${
              isLiveNow
                ? "bg-verde shadow-[0_0_0_3px_rgba(54,95,79,0.28)]"
                : "bg-navy"
            }`}
            aria-hidden="true"
          />
          <span className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            {(city.trim() || t("JoinMe.locationLabel")).toUpperCase()} •{" "}
            {t("JoinMe.liveDispatchTag")}
          </span>
        </div>
      </div>

      {/* Ruled Postcard Form Body */}
      <form
        id={formId}
        onSubmit={handleSubmit}
        className="space-y-6 bg-surface p-4 sm:p-6"
      >
        {/* 1. Category (Share Cost) or Vibe (Meetup) Selector */}
        <section className="space-y-2.5">
          <span className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">
            {mode === "share_cost"
              ? t("JoinMe.whatSplitting")
              : t("JoinMe.whatsTheVibe")}
          </span>

          {mode === "share_cost" ? (
            <div
              className="flex flex-wrap items-center gap-2"
              role="radiogroup"
              aria-label={t("JoinMe.whatSplitting")}
            >
              {SHARE_COST_CATEGORIES.map((item) => {
                const active = category === item.id;
                const label = locale === "th" ? item.labelTh : item.labelEn;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setCategory(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-bold transition ${
                      active
                        ? "border-sun bg-sun/25 text-ink shadow-xs dark:bg-sun/30"
                        : "border-dashed border-border bg-surface text-ink hover:bg-surface-2"
                    }`}
                  >
                    <span aria-hidden="true">{item.icon}</span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              className="flex flex-wrap items-center gap-2"
              role="radiogroup"
              aria-label={t("JoinMe.whatsTheVibe")}
            >
              {MEETUP_VIBES.map((item) => {
                const active = vibe === item.id;
                const label = locale === "th" ? item.labelTh : item.labelEn;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setVibe(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-bold transition ${
                      active
                        ? "border-verde bg-verde text-white shadow-xs"
                        : "border-dashed border-border bg-surface text-ink hover:bg-surface-2"
                    }`}
                  >
                    <span aria-hidden="true">{item.icon}</span>
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* 2. Headline & Field Note */}
        <section className="space-y-4">
          <div className="border-b border-border pb-2.5">
            <label
              htmlFor={`${formId}-title`}
              className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted"
            >
              {mode === "share_cost"
                ? t("JoinMe.fieldTripTitle")
                : t("JoinMe.fieldMeetupHeadline")}{" "}
              *
            </label>
            <input
              id={`${formId}-title`}
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                mode === "share_cost"
                  ? t("JoinMe.fieldTripTitlePlaceholder")
                  : t("JoinMe.fieldMeetupHeadlinePlaceholder")
              }
              className="font-display mt-1.5 w-full border-0 bg-transparent p-0 text-lg font-bold text-ink placeholder:text-ink-muted/55 focus:outline-none sm:text-xl"
            />
          </div>

          {/* Meeting Point & Destination side-by-side */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formId}-meeting-point`}
                className="font-typewriter block text-[10px] font-bold uppercase tracking-[0.12em] text-ink-muted"
              >
                {t("JoinMe.fieldMeetingPoint")}
              </label>
              <div className="mt-1 flex items-center gap-2 rounded-lg border border-dashed border-border bg-surface-2/40 px-3 py-2 focus-within:border-magenta focus-within:bg-surface">
                <span className="shrink-0 text-magenta" aria-hidden="true">
                  📍
                </span>
                <input
                  id={`${formId}-meeting-point`}
                  type="text"
                  value={meetingPoint}
                  onChange={(e) => setMeetingPoint(e.target.value)}
                  placeholder={t("JoinMe.fieldMeetingPointPlaceholder")}
                  className="w-full border-0 bg-transparent p-0 text-sm font-semibold text-ink placeholder:text-ink-muted/60 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={`${formId}-destination`}
                className="font-typewriter block text-[10px] font-bold uppercase tracking-[0.12em] text-ink-muted"
              >
                {t("JoinMe.fieldDestination")}{" "}
                <span className="font-normal">{t("Common.optional")}</span>
              </label>
              <div className="mt-1 flex items-center gap-2 rounded-lg border border-dashed border-border bg-surface-2/40 px-3 py-2 focus-within:border-navy focus-within:bg-surface">
                <span className="shrink-0 text-navy" aria-hidden="true">
                  ⚑
                </span>
                <input
                  id={`${formId}-destination`}
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder={t("JoinMe.fieldDestinationPlaceholder")}
                  className="w-full border-0 bg-transparent p-0 text-sm font-semibold text-ink placeholder:text-ink-muted/60 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3. Interactive Map Picker & City Search ("Pin to Map") */}
        <section className="space-y-3 rounded-xl border-2 border-dashed border-border bg-surface-2/50 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-typewriter text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">
              🗺️ {t("JoinMe.locationLabel")} *
            </span>
            {coords && (
              <span className="font-typewriter rounded bg-surface px-2 py-0.5 text-[10px] font-bold text-verde">
                {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
              </span>
            )}
          </div>

          {/* Search box */}
          <div ref={searchBoxRef} className="relative">
            <div className="relative">
              <span
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted"
                aria-hidden="true"
              >
                🔎
              </span>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => results.length && setShowDropdown(true)}
                placeholder={t("JoinMe.citySearchPlaceholder")}
                className="font-typewriter w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-9 text-xs text-ink outline-none focus:border-magenta focus:ring-2 focus:ring-magenta/20"
              />
              {searching && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  <span className="inline-block h-2 w-2 animate-ping rounded-full bg-magenta" />
                </span>
              )}
            </div>

            {showDropdown && results.length > 0 && (
              <ul className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border-2 border-border bg-surface py-1 shadow-xl">
                {results.map((r, i) => (
                  <li key={`${r.lat},${r.lng}-${i}`}>
                    <button
                      type="button"
                      onClick={() => pickResult(r)}
                      className="flex w-full items-start gap-2 px-3.5 py-2 text-left text-xs hover:bg-surface-2"
                    >
                      <span className="text-magenta" aria-hidden="true">
                        📍
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold text-ink">
                          {r.city || r.displayName.split(",")[0]}
                        </span>
                        <span className="font-typewriter block truncate text-[11px] text-ink-muted">
                          {r.displayName}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Interactive MapView */}
          <div className="overflow-hidden rounded-lg border border-border">
            <MapView
              pins={[]}
              joinMePosts={existingPosts.filter((p) => p.id !== initialPost?.id)}
              draftMarker={
                coords
                  ? {
                      ...coords,
                      variant: mode === "share_cost" ? "share-cost" : "meetup",
                    }
                  : null
              }
              locale={locale}
              initialCenter={coords ? [coords.lng, coords.lat] : undefined}
              initialZoom={coords ? 11 : 5}
              onMapClick={handleMapClick}
              flyTo={flyTo ?? undefined}
              className="h-[240px] w-full sm:h-[290px]"
            />
          </div>

          <p className="font-typewriter text-[11px] text-ink-muted">
            {reverseLoading ? (
              <span>⏳ {t("Add.lookingUp")}</span>
            ) : coords ? (
              <span>
                📍{" "}
                {[city, country].filter(Boolean).join(", ") ||
                  t("Add.unknownSpot")}{" "}
                ({coords.lat.toFixed(4)}, {coords.lng.toFixed(4)})
              </span>
            ) : (
              <span>🗺️ {t("JoinMe.pickOnMapHint")}</span>
            )}
          </p>

          {/* City & Country editable fields */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${formId}-city`}
                className="font-typewriter block text-[10px] font-bold uppercase tracking-[0.12em] text-ink-muted"
              >
                {t("JoinMe.fieldCity")} *
              </label>
              <input
                id={`${formId}-city`}
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder={t("JoinMe.fieldCityPlaceholder")}
                className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-ink outline-none focus:border-magenta"
              />
            </div>
            <div>
              <label
                htmlFor={`${formId}-country`}
                className="font-typewriter block text-[10px] font-bold uppercase tracking-[0.12em] text-ink-muted"
              >
                {t("JoinMe.fieldCountry")}
              </label>
              <input
                id={`${formId}-country`}
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder={t("JoinMe.fieldCountryPlaceholder")}
                className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-ink outline-none focus:border-magenta"
              />
            </div>
          </div>

          {/* Live Now Presence Toggle (with glowing green dot) */}
          <div className="flex items-center justify-between gap-3 border-t border-dashed border-border pt-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`h-3 w-3 shrink-0 rounded-full transition ${
                  isLiveNow
                    ? "bg-verde shadow-[0_0_0_4px_rgba(54,95,79,0.25)]"
                    : "bg-border"
                }`}
                aria-hidden="true"
              />
              <label
                htmlFor={`${formId}-live-now`}
                className="cursor-pointer text-xs font-bold text-ink"
              >
                {t("JoinMe.alreadyAtSpot")}
              </label>
            </div>
            <button
              id={`${formId}-live-now`}
              type="button"
              role="switch"
              aria-checked={isLiveNow}
              onClick={() => setIsLiveNow((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
                isLiveNow
                  ? "border-verde bg-verde"
                  : "border-border bg-kraft"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${
                  isLiveNow ? "translate-x-5.5" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </section>

        {/* 4. Departure Schedule / Timing Row */}
        <section className="space-y-2.5">
          <span className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">
            {mode === "share_cost"
              ? t("JoinMe.departureSchedule")
              : t("JoinMe.timingGroupCap")}
          </span>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-surface-2/40 px-3 py-2 focus-within:border-magenta focus-within:bg-surface">
              <label
                htmlFor={`${formId}-start-date`}
                className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-ink-muted"
              >
                📅 {t("JoinMe.fieldStartDate")} *
              </label>
              <input
                id={`${formId}-start-date`}
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate && endDate < e.target.value) {
                    setEndDate(e.target.value);
                  }
                }}
                className="mt-1 w-full border-0 bg-transparent p-0 text-sm font-semibold text-ink focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-border bg-surface-2/40 px-3 py-2 focus-within:border-magenta focus-within:bg-surface">
              <label
                htmlFor={`${formId}-end-date`}
                className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-ink-muted"
              >
                {t("JoinMe.fieldEndDate")}{" "}
                <span className="font-normal">{t("Common.optional")}</span>
              </label>
              <input
                id={`${formId}-end-date`}
                type="date"
                min={startDate || undefined}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full border-0 bg-transparent p-0 text-sm font-semibold text-ink focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-border bg-surface-2/40 px-3 py-2 focus-within:border-navy focus-within:bg-surface">
              <label
                htmlFor={`${formId}-time`}
                className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-ink-muted"
              >
                🕒 {t("JoinMe.fieldTime")}
              </label>
              <input
                id={`${formId}-time`}
                type="text"
                value={scheduleNote}
                onChange={(e) => setScheduleNote(e.target.value)}
                placeholder={t("JoinMe.fieldTimePlaceholder")}
                className="mt-1 w-full border-0 bg-transparent p-0 text-sm font-semibold text-ink placeholder:text-ink-muted/60 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* 5. Smart Cost-Split Calculator (Share Cost mode) OR Group Cap & Bill Arrangement (Meetup mode) */}
        {mode === "share_cost" ? (
          <section className="space-y-4 rounded-xl border-[3px] border-double border-border bg-surface-2/75 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-ink">
                <CalculatorIcon className="h-4 w-4 text-magenta" />
                <span className="font-typewriter text-xs font-bold uppercase tracking-[0.12em]">
                  {t("JoinMe.calculatorHeading")}
                </span>
              </div>
              <span className="font-typewriter hidden text-[10px] font-bold uppercase tracking-wider text-ink-muted sm:inline">
                {t("JoinMe.autoCalculated")}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Total Est. Cost + Currency */}
              <div className="rounded-lg border border-border bg-surface px-3.5 py-2.5 focus-within:border-magenta">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`${formId}-total-cost`}
                    className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink-muted"
                  >
                    {t("JoinMe.fieldTotalCost")}
                  </label>
                  <select
                    aria-label={t("JoinMe.fieldCurrency")}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="font-typewriter rounded border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-bold text-ink outline-none focus:border-magenta"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {locale === "th" ? c.labelTh : c.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="font-display text-lg font-bold text-magenta">
                    {currencySymbol(currency)}
                  </span>
                  <input
                    id={`${formId}-total-cost`}
                    type="number"
                    min="0"
                    step="50"
                    value={totalCost}
                    onChange={(e) => setTotalCost(e.target.value)}
                    className="font-display w-full border-0 bg-transparent p-0 text-lg font-bold text-ink tabular-nums focus:outline-none"
                  />
                </div>
              </div>

              {/* Total Group Size */}
              <div className="rounded-lg border border-border bg-surface px-3.5 py-2.5 focus-within:border-magenta">
                <label
                  htmlFor={`${formId}-group-size`}
                  className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-ink-muted"
                >
                  {t("JoinMe.fieldGroupSize")}
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    id={`${formId}-group-size`}
                    type="number"
                    min="2"
                    max="50"
                    value={maxSpots}
                    onChange={(e) => setMaxSpots(e.target.value)}
                    className="font-display w-16 border-0 bg-transparent p-0 text-lg font-bold text-ink tabular-nums focus:outline-none"
                  />
                  <span className="text-xs text-ink-muted">
                    {t("JoinMe.peopleInclYou")}
                  </span>
                </div>
              </div>
            </div>

            {/* Live Calculated Result Banner in Sage Green */}
            <div className="flex items-center gap-2.5 rounded-lg border border-verde/35 bg-verde/12 px-3.5 py-2.5 text-verde">
              <PaymentsIcon className="h-5 w-5 shrink-0" />
              <p className="font-display text-sm font-bold tabular-nums sm:text-base">
                {perPersonSplit != null
                  ? t("JoinMe.estimatedSplitBanner", {
                      amount: formatCurrencyAmount(
                        perPersonSplit,
                        currency,
                        locale,
                      ),
                      spots: openSpotsPreview,
                    })
                  : t("JoinMe.spotsOpen", { count: openSpotsPreview })}
              </p>
            </div>

            {/* Checkable Cost Breakdown Tags */}
            <div className="space-y-1.5">
              <span className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {t("JoinMe.costTagsLabel")}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {COST_TAG_PRESETS.map((tag) => {
                  const pressed = costTags.includes(tag.id);
                  const label = locale === "th" ? tag.labelTh : tag.labelEn;
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => toggleCostTag(tag.id)}
                      className={`font-typewriter inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wide transition ${
                        pressed
                          ? "border-verde/45 bg-verde/15 text-verde"
                          : "border-dashed border-border bg-surface text-ink-muted hover:text-ink"
                      }`}
                    >
                      <span aria-hidden="true">{pressed ? "✓" : "+"}</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        ) : (
          <section className="space-y-4 rounded-xl border border-border bg-surface-2/50 p-4">
            {/* Group Cap + Bill Arrangement for Meetup */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[0.8fr_1.4fr]">
              <div className="rounded-lg border border-border bg-surface px-3.5 py-2.5 focus-within:border-verde">
                <label
                  htmlFor={`${formId}-meetup-cap`}
                  className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-ink-muted"
                >
                  👥 {t("JoinMe.fieldGroupSize")}
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    id={`${formId}-meetup-cap`}
                    type="number"
                    min="2"
                    max="50"
                    value={maxSpots}
                    onChange={(e) => setMaxSpots(e.target.value)}
                    className="font-display w-14 border-0 bg-transparent p-0 text-base font-bold text-ink tabular-nums focus:outline-none"
                  />
                  <span className="text-xs text-ink-muted">
                    {t("JoinMe.peopleInclYou")}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  {t("JoinMe.billArrangement")}
                </span>
                <div
                  className="flex flex-wrap items-center gap-2"
                  role="radiogroup"
                  aria-label={t("JoinMe.billArrangement")}
                >
                  {BILL_STYLE_PRESETS.map((preset) => {
                    const active = billStyle === preset.id;
                    const label =
                      locale === "th" ? preset.labelTh : preset.labelEn;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setBillStyle(preset.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                          active
                            ? "border-2 border-ink bg-surface text-ink shadow-xs"
                            : "border-border bg-surface-2 text-ink-muted hover:text-ink"
                        }`}
                      >
                        <span aria-hidden="true">{preset.icon}</span>
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 6. Field Note / Trip Details */}
        <section className="space-y-1.5">
          <label
            htmlFor={`${formId}-details`}
            className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted"
          >
            ✎{" "}
            {mode === "share_cost"
              ? t("JoinMe.fieldDetails")
              : t("JoinMe.fieldFieldNote")}{" "}
            <span className="font-normal">{t("Common.optional")}</span>
          </label>
          <textarea
            id={`${formId}-details`}
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={
              mode === "share_cost"
                ? t("JoinMe.fieldDetailsPlaceholder")
                : t("JoinMe.fieldFieldNotePlaceholder")
            }
            className="journal-lined w-full rounded-lg border border-border px-3.5 py-2 text-sm text-ink outline-none focus:border-magenta focus:ring-2 focus:ring-magenta/20"
          />
        </section>

        {/* 7. Vibe & Safety Settings / Welcome Tags + Switches */}
        <section className="space-y-4">
          <div className="space-y-2">
            <span className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">
              {mode === "share_cost"
                ? t("JoinMe.vibeSafetyHeading")
                : t("JoinMe.languageWelcomeTags")}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {activeSafetyPresets.map((tag) => {
                const pressed = welcomeTags.includes(tag.id);
                const label = locale === "th" ? tag.labelTh : tag.labelEn;
                const activeClasses =
                  mode === "share_cost"
                    ? "border-magenta bg-magenta text-white"
                    : "border-verde bg-verde text-white";
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => toggleWelcomeTag(tag.id)}
                    className={`font-typewriter inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase tracking-wide transition ${
                      pressed
                        ? activeClasses
                        : "border-border bg-surface text-ink hover:bg-surface-2"
                    }`}
                  >
                    {tag.id === "en_th" ? (
                      <EnThFlags />
                    ) : (
                      <span aria-hidden="true">{tag.icon}</span>
                    )}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggle Switch: Require Host Approval (Share Cost) OR Allow Instant Join (Meetup) */}
          <div className="flex items-center justify-between gap-4 border-t border-dashed border-border pt-3.5">
            <div className="flex items-center gap-2.5">
              <span className="text-base text-magenta" aria-hidden="true">
                {mode === "share_cost" ? "🛡️" : "⚡"}
              </span>
              <label
                htmlFor={`${formId}-join-mode`}
                className="cursor-pointer text-xs font-bold text-ink"
              >
                {mode === "share_cost"
                  ? t("JoinMe.requireHostApproval")
                  : t("JoinMe.allowInstantJoin")}
              </label>
            </div>
            <button
              id={`${formId}-join-mode`}
              type="button"
              role="switch"
              aria-checked={
                mode === "share_cost" ? requireHostApproval : instantJoin
              }
              onClick={() => setInstantJoin((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
                (mode === "share_cost" ? requireHostApproval : instantJoin)
                  ? "border-magenta bg-magenta"
                  : "border-border bg-kraft"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${
                  (mode === "share_cost" ? requireHostApproval : instantJoin)
                    ? "translate-x-5.5"
                    : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Toggle Switch: Live Chat Group */}
          <div className="flex items-center justify-between gap-4 border-t border-dashed border-border pt-3.5">
            <div className="flex items-center gap-2.5">
              <span className="text-base text-navy" aria-hidden="true">
                💬
              </span>
              <div>
                <label
                  htmlFor={`${formId}-live-chat`}
                  className="block cursor-pointer text-xs font-bold text-ink"
                >
                  {t("JoinMe.liveChatGroup")}
                </label>
                <span className="text-[11px] text-ink-muted">
                  {t("JoinMe.liveChatGroupDesc")}
                </span>
              </div>
            </div>
            <button
              id={`${formId}-live-chat`}
              type="button"
              role="switch"
              aria-checked={liveChatEnabled}
              onClick={() => setLiveChatEnabled((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
                liveChatEnabled
                  ? "border-magenta bg-magenta"
                  : "border-border bg-kraft"
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${
                  liveChatEnabled ? "translate-x-5.5" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </section>

        {error && (
          <p
            role="alert"
            className="font-typewriter rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
          >
            {error}
          </p>
        )}

        {/* Bottom Submit Action Row */}
        <div className="flex flex-wrap items-center gap-2.5 border-t border-dashed border-border pt-4">
          <button
            type="submit"
            disabled={saving}
            className={`font-typewriter inline-flex flex-1 items-center justify-center gap-2 rounded-lg border-2 border-ink px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-[3px_3px_0px_var(--ink)] transition hover:-translate-y-0.5 hover:opacity-95 disabled:opacity-60 ${
              mode === "share_cost" ? "bg-magenta" : "bg-verde"
            }`}
          >
            <PushPinIcon className="h-4 w-4" />
            <span>
              {saving
                ? isEditing
                  ? t("JoinMe.saving")
                  : t("JoinMe.publishing")
                : isEditing
                  ? t("JoinMe.saveChanges")
                  : mode === "share_cost"
                    ? t("JoinMe.pinToMap")
                    : t("JoinMe.pinMeetup")}
            </span>
          </button>
          <button
            type="button"
            onClick={handleCancelClick}
            disabled={saving}
            className="font-typewriter rounded-lg border border-border bg-surface-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-ink-muted hover:text-ink disabled:opacity-50"
          >
            {t("JoinMe.cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}

export default JoinMeComposer;
