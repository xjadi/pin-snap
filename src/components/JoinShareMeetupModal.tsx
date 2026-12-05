"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import MapView from "@/components/MapView";
import { useAuth } from "@/components/AuthProvider";
import { createClient } from "@/lib/supabase/client";
import { reverseGeocode, searchPlace, type GeocodeResult } from "@/lib/geocode";
import { countryFlag } from "@/lib/pin";
import {
  BILL_STYLE_PRESETS,
  MEETUP_VIBES,
  MEETUP_WELCOME_TAG_PRESETS,
  calculateCostPerPerson,
  calculateSpotsRemaining,
  formatBillStyle,
  formatCategory,
  formatCurrencyAmount,
  formatMeetupVibe,
  formatScheduleRange,
  isPostFull,
  todayLocalYmd,
  type BillStyleId,
  type JoinMePost,
  type JoinMeReply,
  type MeetupVibeId,
  type WelcomeTagId,
} from "@/lib/joinMe";
import { insertJoinMePost, insertJoinMeReply } from "@/lib/joinMeQueries";

export interface JoinShareMeetupModalProps {
  post?: JoinMePost | null;
  initialTab?: "join" | "meetup";
  initialCoords?: { lat: number; lng: number; city?: string; country?: string };
  locale?: string;
  onClose: () => void;
  onJoined?: (reply: JoinMeReply, updatedPost: JoinMePost) => void;
  onMeetupCreated?: (meetupPost: JoinMePost) => void;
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

function CompassIcon({ className = "h-5 w-5" }: { className?: string }) {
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
      <circle cx="12" cy="12" r="10" />
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
    </svg>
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

export function JoinShareMeetupModal({
  post = null,
  initialTab,
  initialCoords,
  locale = "en",
  onClose,
  onJoined,
  onMeetupCreated,
}: JoinShareMeetupModalProps) {
  const t = useTranslations();
  const titleId = useId();
  const formId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onCloseRef = useRef(onClose);
  const supabase = useMemo(() => createClient(), []);
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const hasHostPost = Boolean(post);
  const [activeTab, setActiveTab] = useState<"join" | "meetup">(
    hasHostPost ? (initialTab ?? "join") : "meetup",
  );

  // Join-request state (when joining a host's post)
  const spotsRemaining = post ? calculateSpotsRemaining(post) : null;
  const postIsFull = post ? isPostFull(post) : false;
  const maxSelectableSpots =
    spotsRemaining != null ? Math.max(1, Math.min(4, spotsRemaining)) : 4;

  const [spotsRequested, setSpotsRequested] = useState<number>(1);
  const [joinVibe, setJoinVibe] = useState<MeetupVibeId | "">("");
  const [joinBillConfirm, setJoinBillConfirm] = useState<BillStyleId>(
    (post?.bill_style as BillStyleId) ||
      (post?.post_type === "share_cost" ? "even_split" : "pay_own"),
  );
  const [introNote, setIntroNote] = useState<string>("");

  // Social Meetup composer state (from pinsnap_post_a_social_meetup)
  const [meetupVibe, setMeetupVibe] = useState<MeetupVibeId>("party_drinks");
  const [meetupHeadline, setMeetupHeadline] = useState<string>(
    post
      ? `${locale === "th" ? "นัดเจอก่อน/หลังทริป" : "Meetup near"} ${post.destination || post.city}`
      : "",
  );
  const [meetupNote, setMeetupNote] = useState<string>("");
  const [meetupSpot, setMeetupSpot] = useState<string>(
    post?.meeting_point || post?.city || initialCoords?.city || "",
  );
  const [meetupCity, setMeetupCity] = useState<string>(
    post?.city || initialCoords?.city || "",
  );
  const [meetupCountry, setMeetupCountry] = useState<string>(
    post?.country || initialCoords?.country || "",
  );
  const [meetupCoords, setMeetupCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(
    post
      ? { lat: post.lat, lng: post.lng }
      : initialCoords
        ? { lat: initialCoords.lat, lng: initialCoords.lng }
        : null,
  );
  const [meetupDate, setMeetupDate] = useState<string>(
    post?.start_date || todayLocalYmd(),
  );
  const [meetupTimeNote, setMeetupTimeNote] = useState<string>(
    post?.schedule_note || "",
  );
  const [meetupGroupCap, setMeetupGroupCap] = useState<string>("6");
  const [meetupBillStyle, setMeetupBillStyle] = useState<BillStyleId>("pay_own");
  const [meetupWelcomeTags, setMeetupWelcomeTags] = useState<WelcomeTagId[]>([
    "solo_welcome",
  ]);
  const [meetupLiveNow, setMeetupLiveNow] = useState<boolean>(true);
  const [meetupInstantJoin, setMeetupInstantJoin] = useState<boolean>(true);
  const [showMapPicker, setShowMapPicker] = useState<boolean>(!meetupCoords);

  // Place search for standalone / companion meetup
  const [searchQuery, setSearchQuery] = useState<string>(
    post?.city || initialCoords?.city || "",
  );
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState<boolean>(false);
  const [reverseLoading, setReverseLoading] = useState<boolean>(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [flyTo, setFlyTo] = useState<{
    center: [number, number];
    zoom?: number;
    nonce: number;
  } | null>(null);
  const flyNonceRef = useRef(0);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Open native modal dialog via showModal() + Safari pointer-outside light-dismiss fallback.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      dialog.showModal();
    }

    const handleClose = () => {
      dialog.returnValue = "";
      onCloseRef.current();
    };
    dialog.addEventListener("close", handleClose);

    let cleanupFallback: (() => void) | undefined;
    if (
      typeof HTMLDialogElement !== "undefined" &&
      !("closedBy" in HTMLDialogElement.prototype)
    ) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) dialog.close();
      };
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupFallback?.();
      if (dialog.open) dialog.close();
    };
  }, []);

  // Debounced place search when in meetup tab
  useEffect(() => {
    if (activeTab !== "meetup") return;
    const q = searchQuery.trim();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (q.length < 2) {
      timer = setTimeout(() => {
        if (cancelled) return;
        setSearchResults([]);
        setShowSearchDropdown(false);
      }, 0);
    } else {
      timer = setTimeout(async () => {
        if (cancelled) return;
        setSearching(true);
        const r = await searchPlace(q);
        if (cancelled) return;
        setSearchResults(r);
        setShowSearchDropdown(true);
        setSearching(false);
      }, 400);
    }
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [searchQuery, activeTab]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (!searchBoxRef.current) return;
      if (!searchBoxRef.current.contains(e.target as Node)) {
        setShowSearchDropdown(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  function pickSearchResult(r: GeocodeResult) {
    setShowSearchDropdown(false);
    const shortName = r.city || r.displayName.split(",")[0];
    setSearchQuery(shortName);
    setMeetupCity(shortName);
    setMeetupCountry(r.country);
    if (!meetupSpot.trim()) {
      setMeetupSpot(r.displayName.split(",").slice(0, 2).join(", ").trim());
    }
    setMeetupCoords({ lat: r.lat, lng: r.lng });
    setError(null);
    flyNonceRef.current += 1;
    setFlyTo({ center: [r.lng, r.lat], zoom: 12, nonce: flyNonceRef.current });
  }

  async function handleMapClick(lng: number, lat: number) {
    setError(null);
    setMeetupCoords({ lat, lng });
    setReverseLoading(true);
    const place = await reverseGeocode(lat, lng);
    setReverseLoading(false);
    if (place.city) {
      setMeetupCity(place.city);
      setSearchQuery(place.city);
      if (!meetupSpot.trim()) setMeetupSpot(place.city);
    }
    if (place.country) {
      setMeetupCountry(place.country);
    }
  }

  function toggleMeetupWelcomeTag(id: WelcomeTagId) {
    setMeetupWelcomeTags((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  // Host post derived metrics
  const perPersonCost = post
    ? calculateCostPerPerson(post.total_cost, post.max_spots)
    : null;
  const totalForSelectedSpots =
    perPersonCost != null ? perPersonCost * spotsRequested : null;
  const hostLocation = post
    ? [post.city, post.country].filter(Boolean).join(", ")
    : "";
  const hostSchedule = post
    ? formatScheduleRange(post.start_date, post.end_date, locale)
    : "";
  const categoryBadge = post?.category
    ? formatCategory(post.category, locale)
    : null;
  const vibeBadge = post?.vibe ? formatMeetupVibe(post.vibe, locale) : null;

  async function handleSubmitJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!post) return;
    setError(null);

    if (!user) {
      setError(t("JoinMe.signInToReply"));
      return;
    }

    const trimmedNote = introNote.trim();
    const metaTags: string[] = [];
    if (joinVibe) {
      const v = formatMeetupVibe(joinVibe, locale);
      metaTags.push(`${v.icon} ${v.label}`);
    }
    if (joinBillConfirm) {
      const b = formatBillStyle(joinBillConfirm, locale);
      metaTags.push(`${b.icon} ${b.label}`);
    }
    const baseMessage =
      trimmedNote ||
      (post.post_type === "share_cost"
        ? t("JoinMe.spotsSelected", { count: spotsRequested })
        : t("JoinMe.intentJoin"));
    const bodyText =
      metaTags.length > 0
        ? `${baseMessage}\n[${metaTags.join(" · ")}]`
        : baseMessage;

    setSubmitting(true);
    const { reply, error: replyErr } = await insertJoinMeReply(
      supabase,
      post.id,
      user.id,
      {
        body: bodyText,
        intent: "join",
        spots_requested: spotsRequested,
        reply_kind: "join_request",
      },
      t("Fallback.pinner"),
    );
    setSubmitting(false);

    if (replyErr || !reply) {
      setError(t("JoinMe.errReplyFailed"));
      return;
    }

    const updatedPost: JoinMePost = {
      ...post,
      reply_count: post.reply_count + 1,
      joiner_count:
        user.id === post.owner_id ? post.joiner_count : post.joiner_count + 1,
      joiner_spots:
        user.id === post.owner_id
          ? post.joiner_spots
          : post.joiner_spots + spotsRequested,
    };

    onJoined?.(reply, updatedPost);
    dialogRef.current?.close();
  }

  async function handleSubmitMeetup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!user) {
      setError(t("JoinMe.signInToPost"));
      return;
    }
    if (!meetupCoords) {
      setError(t("JoinMe.errPickLocation"));
      setShowMapPicker(true);
      return;
    }
    const resolvedCity = meetupCity.trim() || meetupSpot.trim();
    if (!meetupHeadline.trim() || !resolvedCity || !meetupDate) {
      setError(t("JoinMe.errMissingFields"));
      return;
    }

    const capNum = parseInt(meetupGroupCap, 10);
    const parsedCap =
      Number.isFinite(capNum) && capNum >= 2 ? Math.min(50, capNum) : 6;

    setSubmitting(true);
    const { post: created, error: createErr } = await insertJoinMePost(
      supabase,
      user.id,
      {
        post_type: "meetup",
        vibe: meetupVibe,
        title: meetupHeadline.trim(),
        city: resolvedCity,
        country: meetupCountry.trim(),
        meeting_point: meetupSpot.trim(),
        destination: post?.destination || "",
        lat: meetupCoords.lat,
        lng: meetupCoords.lng,
        start_date: meetupDate,
        end_date: null,
        schedule_note: meetupTimeNote.trim(),
        details: meetupNote.trim(),
        total_cost: null,
        currency: "THB",
        max_spots: parsedCap,
        cost_tags: [],
        bill_style: meetupBillStyle,
        welcome_tags: meetupWelcomeTags,
        is_live_now: meetupLiveNow,
        instant_join: meetupInstantJoin,
        live_chat_enabled: true,
      },
      t("Fallback.pinner"),
    );
    setSubmitting(false);

    if (createErr || !created) {
      setError(t("JoinMe.errSaveFailed"));
      return;
    }

    onMeetupCreated?.(created);
    dialogRef.current?.close();
  }

  const spotOptions = [1, 2, 3].filter((n) => n <= maxSelectableSpots);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto max-h-[92vh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto rounded-xl border-2 border-border bg-surface p-0 text-ink shadow-2xl sm:w-[calc(100%-2rem)]"
    >
      {/* Top Airmail Striped Border */}
      <div className="airmail-stripe sticky top-0 z-30" aria-hidden="true" />

      {/* Sticky Modal Header Bar */}
      <div className="sticky top-[7px] z-20 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur-xs sm:px-5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-ink-muted transition hover:bg-surface-2 hover:text-ink"
          >
            {t("JoinMe.cancel")}
          </button>

          <div className="flex min-w-0 items-center justify-center gap-1.5">
            <CompassIcon className="h-4 w-4 shrink-0 text-magenta" />
            <h2
              id={titleId}
              className="font-display truncate text-sm font-bold text-ink sm:text-base"
            >
              {activeTab === "join" && post
                ? post.post_type === "share_cost"
                  ? t("JoinMe.requestToJoinTitle")
                  : t("JoinMe.requestToJoinMeetupTitle")
                : t("JoinMe.postMeetupCta")}
            </h2>
          </div>

          {activeTab === "meetup" && user ? (
            <button
              type="submit"
              form={formId}
              disabled={submitting}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-magenta px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white shadow-[0_2px_0_rgba(80,20,10,0.65)] transition hover:opacity-95 active:translate-y-0.5 disabled:opacity-60"
            >
              <PushPinIcon className="h-3.5 w-3.5" />
              <span>
                {submitting ? t("JoinMe.publishing") : t("JoinMe.pinMeetup")}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label={t("Modal.close")}
              className="font-typewriter flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 text-xs font-bold text-ink-muted hover:text-ink"
            >
              ✕
            </button>
          )}
        </div>

        {/* Optional Tab Switcher when opened from a Host's Share Cost / Join Me Post */}
        {hasHostPost && (
          <div
            role="tablist"
            className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface-2 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "join"}
              onClick={() => {
                setActiveTab("join");
                setError(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${
                activeTab === "join"
                  ? "bg-magenta text-white shadow-xs"
                  : "bg-surface text-ink-muted hover:text-ink"
              }`}
            >
              🙋 {t("JoinMe.joinTabLabel")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "meetup"}
              onClick={() => {
                setActiveTab("meetup");
                setError(null);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-bold transition ${
                activeTab === "meetup"
                  ? "bg-verde text-white shadow-xs"
                  : "bg-surface text-ink-muted hover:text-ink"
              }`}
            >
              🧭 {t("JoinMe.companionMeetupTabLabel")}
            </button>
          </div>
        )}
      </div>

      {/* BODY: TAB A — JOIN HOST'S SHARE COST / MEETUP */}
      {activeTab === "join" && post ? (
        <form onSubmit={handleSubmitJoin} className="space-y-5 p-4 sm:p-6">
          {/* Host Trip Dispatch Summary Card */}
          <div className="space-y-3 rounded-xl border border-dashed border-border bg-surface-2/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-typewriter text-[10px] font-bold uppercase tracking-[0.14em] text-magenta">
                  {post.post_type === "share_cost"
                    ? categoryBadge
                      ? `${categoryBadge.icon} ${categoryBadge.label}`
                      : t("JoinMe.typeShareCost")
                    : vibeBadge
                      ? `${vibeBadge.icon} ${vibeBadge.label}`
                      : t("JoinMe.typeMeetup")}
                  {post.destination ? ` • ${post.destination}` : ""}
                </span>
                {post.is_live_now && (
                  <span className="font-typewriter inline-flex items-center gap-1 rounded-full border border-verde/40 bg-verde/15 px-2 py-0.5 text-[10px] font-bold uppercase text-verde">
                    <span className="h-1.5 w-1.5 rounded-full bg-verde" />
                    {t("JoinMe.liveNowBadge")}
                  </span>
                )}
              </div>
              <span className="luggage-tag text-[11px]">
                {post.country && (
                  <span aria-hidden="true">{countryFlag(post.country)}</span>
                )}
                <span>{hostLocation}</span>
              </span>
            </div>

            <h3 className="font-display text-lg font-bold text-ink">
              {post.title}
            </h3>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <span className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border border-border bg-surface text-[11px]">
                  {post.owner_avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={post.owner_avatar_url}
                      alt={post.owner_display_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    "🙂"
                  )}
                </span>
                {t("JoinMe.hostedBy")} {post.owner_display_name}
              </span>
              <span>📅 {hostSchedule}</span>
              {post.schedule_note && <span>🕒 {post.schedule_note}</span>}
              {post.meeting_point && <span>📍 {post.meeting_point}</span>}
            </div>
          </div>

          {/* Estimated Split Card + Spot Selector (matches Stitch bottom sheet) */}
          <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-verde/40 bg-verde/12 px-4 py-3 text-verde">
              <div className="min-w-0">
                <span className="font-typewriter block text-[10px] font-bold uppercase tracking-wider opacity-85">
                  {t("JoinMe.estimatedShareLabel")}
                </span>
                <p className="font-display mt-0.5 text-base font-bold tabular-nums">
                  {perPersonCost != null && totalForSelectedSpots != null
                    ? spotsRequested > 1
                      ? t("JoinMe.totalForSpots", {
                          amount: formatCurrencyAmount(
                            totalForSelectedSpots,
                            post.currency,
                            locale,
                          ),
                          count: spotsRequested,
                        })
                      : t("JoinMe.perPerson", {
                          amount: formatCurrencyAmount(
                            perPersonCost,
                            post.currency,
                            locale,
                          ),
                        })
                    : post.bill_style
                      ? (() => {
                          const b = formatBillStyle(post.bill_style, locale);
                          return `${b.icon} ${b.label}`;
                        })()
                      : t("JoinMe.typeMeetup")}
                </p>
              </div>
              {spotsRemaining != null && (
                <span className="font-typewriter shrink-0 rounded bg-surface/80 px-2 py-0.5 text-[10px] font-bold uppercase tabular-nums text-verde">
                  {spotsRemaining > 0
                    ? t("JoinMe.spotsLeft", { count: spotsRemaining })
                    : t("JoinMe.fullBadge")}
                </span>
              )}
            </div>

            {/* 1 Spot / 2 Spots / 3 Spots Selector */}
            <div className="flex flex-col justify-center gap-1.5 rounded-lg border border-border bg-surface-2/60 px-3.5 py-2.5">
              <span className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {t("JoinMe.selectSpots")}
              </span>
              <div
                className="flex items-center gap-1.5"
                role="radiogroup"
                aria-label={t("JoinMe.selectSpots")}
              >
                {spotOptions.map((n) => {
                  const active = spotsRequested === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={postIsFull}
                      onClick={() => setSpotsRequested(n)}
                      className={`flex-1 rounded-md border px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                        active
                          ? "border-magenta bg-magenta text-white shadow-xs"
                          : "border-border bg-surface text-ink hover:bg-kraft/40"
                      }`}
                    >
                      {n === 1
                        ? t("JoinMe.oneSpot")
                        : n === 2
                          ? t("JoinMe.twoSpots")
                          : t("JoinMe.spotsSelected", { count: n })}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quick Vibe & Bill Confirmation Pills */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <span className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {t("JoinMe.billArrangement")}
              </span>
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="radiogroup"
                aria-label={t("JoinMe.billArrangement")}
              >
                {BILL_STYLE_PRESETS.map((preset) => {
                  const active = joinBillConfirm === preset.id;
                  const label = locale === "th" ? preset.labelTh : preset.labelEn;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setJoinBillConfirm(preset.id)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition ${
                        active
                          ? "border-2 border-ink bg-surface text-ink"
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

            <div className="space-y-1.5">
              <span className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {t("JoinMe.whatsTheVibe")}{" "}
                <span className="font-normal">{t("Common.optional")}</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {MEETUP_VIBES.map((item) => {
                  const active = joinVibe === item.id;
                  const label = locale === "th" ? item.labelTh : item.labelEn;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setJoinVibe(active ? "" : item.id)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? "border-verde bg-verde text-white"
                          : "border-dashed border-border bg-surface text-ink-muted hover:text-ink"
                      }`}
                    >
                      <span aria-hidden="true">{item.icon}</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Short Intro Message Box */}
          <div className="space-y-1.5">
            <label
              htmlFor={`${formId}-intro`}
              className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted"
            >
              {t("JoinMe.introToHost")}
            </label>
            <textarea
              id={`${formId}-intro`}
              rows={3}
              value={introNote}
              onChange={(e) => setIntroNote(e.target.value)}
              placeholder={t("JoinMe.introToHostPlaceholder", {
                host: post.owner_display_name,
              })}
              className="journal-lined w-full rounded-lg border border-dashed border-border px-3.5 py-2 text-sm text-ink outline-none focus:border-magenta focus:ring-2 focus:ring-magenta/20"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="font-typewriter rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
            >
              {error}
            </p>
          )}

          {/* Auth / Full / Submit CTA */}
          {authLoading ? null : !user ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-surface-2 p-3.5">
              <p className="font-typewriter text-xs text-ink-muted">
                {t("JoinMe.signInToReply")}
              </p>
              <Link
                href={`/login?next=${encodeURIComponent(`/join-me/${post.id}`)}`}
                onClick={() => dialogRef.current?.close()}
                className="font-typewriter rounded-lg border-2 border-ink bg-magenta px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-[2px_2px_0px_var(--ink)]"
              >
                {t("Nav.logIn")}
              </Link>
            </div>
          ) : postIsFull ? (
            <div className="rounded-lg border border-dashed border-border bg-surface-2 p-3.5 text-center">
              <p className="font-typewriter text-xs font-bold text-ink-muted">
                {t("JoinMe.closedNotice")}
              </p>
            </div>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="font-display inline-flex w-full items-center justify-center gap-2 rounded-lg bg-magenta px-5 py-3 text-sm font-bold text-white shadow-[0_3px_0_rgba(80,20,10,0.65)] transition hover:opacity-95 active:translate-y-0.5 disabled:opacity-60"
            >
              <span aria-hidden="true">👋</span>
              <span>
                {submitting
                  ? t("JoinMe.postingReply")
                  : post.instant_join
                    ? t("JoinMe.joinInstantlyCta")
                    : t("JoinMe.sendJoinRequestCta")}
              </span>
            </button>
          )}
        </form>
      ) : (
        /* BODY: TAB B — POST A SOCIAL MEETUP (pinsnap_post_a_social_meetup/code.html) */
        <form
          id={formId}
          onSubmit={handleSubmitMeetup}
          className="space-y-5 p-4 sm:p-6"
        >
          {/* Dispatch Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-border pb-3">
            <div>
              <p className="font-typewriter text-[11px] font-bold uppercase tracking-[0.14em] text-magenta">
                {t("JoinMe.kickerMeetup")}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {t("JoinMe.subtextMeetup")}
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded border border-dashed border-border bg-surface-2 px-2.5 py-1">
              <span
                className={`h-2 w-2 rounded-full ${
                  meetupLiveNow
                    ? "bg-verde shadow-[0_0_0_3px_rgba(54,95,79,0.25)]"
                    : "bg-border"
                }`}
                aria-hidden="true"
              />
              <span className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {(meetupCity || t("JoinMe.typeMeetup")).toUpperCase()} •{" "}
                {t("JoinMe.liveDispatchTag")}
              </span>
            </div>
          </div>

          {/* 1. Meetup Vibe Selector */}
          <section className="space-y-2">
            <span className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">
              {t("JoinMe.whatsTheVibe")}
            </span>
            <div
              className="flex flex-wrap items-center gap-2"
              role="radiogroup"
              aria-label={t("JoinMe.whatsTheVibe")}
            >
              {MEETUP_VIBES.map((item) => {
                const active = meetupVibe === item.id;
                const label = locale === "th" ? item.labelTh : item.labelEn;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setMeetupVibe(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold transition ${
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
          </section>

          {/* 2. Headline & Field Note */}
          <section className="space-y-3">
            <div className="border-b border-border pb-2">
              <label
                htmlFor={`${formId}-meetup-headline`}
                className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted"
              >
                {t("JoinMe.fieldMeetupHeadline")} *
              </label>
              <textarea
                id={`${formId}-meetup-headline`}
                rows={2}
                required
                value={meetupHeadline}
                onChange={(e) => setMeetupHeadline(e.target.value)}
                placeholder={t("JoinMe.fieldMeetupHeadlinePlaceholder")}
                className="font-display mt-1 w-full resize-none border-0 bg-transparent p-0 text-base font-bold text-ink placeholder:text-ink-muted/55 focus:outline-none sm:text-lg"
              />
            </div>

            <div className="border-b border-dashed border-border pb-2">
              <label
                htmlFor={`${formId}-meetup-note`}
                className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted"
              >
                {t("JoinMe.fieldFieldNote")}{" "}
                <span className="font-normal">{t("Common.optional")}</span>
              </label>
              <textarea
                id={`${formId}-meetup-note`}
                rows={2}
                value={meetupNote}
                onChange={(e) => setMeetupNote(e.target.value)}
                placeholder={t("JoinMe.fieldFieldNotePlaceholder")}
                className="journal-lined mt-1 w-full resize-none rounded-md border border-border/70 px-3 py-1.5 text-sm text-ink placeholder:text-ink-muted/55 focus:border-verde focus:outline-none"
              />
            </div>
          </section>

          {/* 3. Spot & Live Presence Box (Highlighted Dashed-Border Postcard Box) */}
          <section className="space-y-3 rounded-xl border-2 border-dashed border-border bg-surface-2/65 p-3.5 sm:p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`${formId}-meetup-spot`}
                  className="font-typewriter text-[10px] font-bold uppercase tracking-[0.12em] text-ink-muted"
                >
                  {t("JoinMe.spotPresenceHeading")} *
                </label>
                <button
                  type="button"
                  onClick={() => setShowMapPicker((v) => !v)}
                  className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-navy hover:underline"
                >
                  {showMapPicker ? "▲" : "🗺️"} {t("JoinMe.pinToMap")}
                </button>
              </div>
              <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 focus-within:border-magenta">
                <span className="shrink-0 text-magenta" aria-hidden="true">
                  📍
                </span>
                <input
                  id={`${formId}-meetup-spot`}
                  type="text"
                  required
                  value={meetupSpot}
                  onChange={(e) => setMeetupSpot(e.target.value)}
                  placeholder={t("JoinMe.fieldMeetingPointPlaceholder")}
                  className="w-full border-0 bg-transparent p-0 text-sm font-semibold text-ink placeholder:text-ink-muted/60 focus:outline-none"
                />
              </div>
            </div>

            {/* Quick City/Place Search + Collapsible Map Picker */}
            <div ref={searchBoxRef} className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() =>
                  searchResults.length && setShowSearchDropdown(true)
                }
                placeholder={t("JoinMe.citySearchPlaceholder")}
                className="font-typewriter w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-verde"
              />
              {searching && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  <span className="inline-block h-2 w-2 animate-ping rounded-full bg-verde" />
                </span>
              )}
              {showSearchDropdown && searchResults.length > 0 && (
                <ul className="absolute z-30 mt-1 max-h-44 w-full overflow-y-auto rounded-lg border border-border bg-surface py-1 shadow-lg">
                  {searchResults.map((r, i) => (
                    <li key={`${r.lat},${r.lng}-${i}`}>
                      <button
                        type="button"
                        onClick={() => pickSearchResult(r)}
                        className="flex w-full items-start gap-2 px-3 py-1.5 text-left text-xs hover:bg-surface-2"
                      >
                        <span className="text-verde" aria-hidden="true">
                          📍
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold text-ink">
                            {r.city || r.displayName.split(",")[0]}
                          </span>
                          <span className="font-typewriter block truncate text-[10px] text-ink-muted">
                            {r.displayName}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {showMapPicker && (
              <div className="space-y-1.5">
                <div className="overflow-hidden rounded-lg border border-border">
                  <MapView
                    pins={[]}
                    joinMePosts={post ? [post] : []}
                    draftMarker={
                      meetupCoords
                        ? { ...meetupCoords, variant: "meetup" }
                        : null
                    }
                    locale={locale}
                    initialCenter={
                      meetupCoords
                        ? [meetupCoords.lng, meetupCoords.lat]
                        : undefined
                    }
                    initialZoom={meetupCoords ? 12 : 5}
                    onMapClick={handleMapClick}
                    flyTo={flyTo ?? undefined}
                    className="h-[190px] w-full"
                  />
                </div>
                <p className="font-typewriter text-[10px] text-ink-muted">
                  {reverseLoading
                    ? `⏳ ${t("Add.lookingUp")}`
                    : meetupCoords
                      ? `📍 ${[meetupCity, meetupCountry].filter(Boolean).join(", ") || t("Add.unknownSpot")} (${meetupCoords.lat.toFixed(4)}, ${meetupCoords.lng.toFixed(4)})`
                      : `🗺️ ${t("JoinMe.pickOnMapHint")}`}
                </p>
              </div>
            )}

            {/* Prominent Toggle Switch with Glowing Green Dot */}
            <div className="flex items-center justify-between gap-3 border-t border-dashed border-border pt-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`h-3 w-3 shrink-0 rounded-full transition ${
                    meetupLiveNow
                      ? "bg-verde shadow-[0_0_0_4px_rgba(54,95,79,0.25)]"
                      : "bg-border"
                  }`}
                  aria-hidden="true"
                />
                <label
                  htmlFor={`${formId}-meetup-live-now`}
                  className="cursor-pointer text-xs font-bold text-ink"
                >
                  {t("JoinMe.alreadyAtSpot")}
                </label>
              </div>
              <button
                id={`${formId}-meetup-live-now`}
                type="button"
                role="switch"
                aria-checked={meetupLiveNow}
                onClick={() => setMeetupLiveNow((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
                  meetupLiveNow
                    ? "border-verde bg-verde"
                    : "border-border bg-kraft"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${
                    meetupLiveNow ? "translate-x-5.5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </section>

          {/* 4. Timing, Group Cap & Bill Arrangement */}
          <section className="space-y-3">
            <span className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">
              {t("JoinMe.timingGroupCap")}
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-surface-2/45 px-3 py-2">
                <label
                  htmlFor={`${formId}-meetup-date`}
                  className="font-typewriter block text-[10px] font-bold uppercase text-ink-muted"
                >
                  📅 {t("JoinMe.fieldStartDate")}
                </label>
                <input
                  id={`${formId}-meetup-date`}
                  type="date"
                  required
                  value={meetupDate}
                  onChange={(e) => setMeetupDate(e.target.value)}
                  className="mt-0.5 w-full border-0 bg-transparent p-0 text-xs font-bold text-ink focus:outline-none"
                />
              </div>
              <div className="rounded-lg border border-border bg-surface-2/45 px-3 py-2">
                <label
                  htmlFor={`${formId}-meetup-time`}
                  className="font-typewriter block text-[10px] font-bold uppercase text-ink-muted"
                >
                  🕒 {t("JoinMe.fieldTime")}
                </label>
                <input
                  id={`${formId}-meetup-time`}
                  type="text"
                  value={meetupTimeNote}
                  onChange={(e) => setMeetupTimeNote(e.target.value)}
                  placeholder="17:45 – 21:00"
                  className="mt-0.5 w-full border-0 bg-transparent p-0 text-xs font-bold text-ink placeholder:text-ink-muted/60 focus:outline-none"
                />
              </div>
              <div className="rounded-lg border border-border bg-surface-2/45 px-3 py-2">
                <label
                  htmlFor={`${formId}-meetup-cap`}
                  className="font-typewriter block text-[10px] font-bold uppercase text-ink-muted"
                >
                  👥 {t("JoinMe.fieldGroupSize")}
                </label>
                <div className="mt-0.5 flex items-center gap-1.5">
                  <input
                    id={`${formId}-meetup-cap`}
                    type="number"
                    min="2"
                    max="50"
                    value={meetupGroupCap}
                    onChange={(e) => setMeetupGroupCap(e.target.value)}
                    className="w-12 border-0 bg-transparent p-0 text-xs font-bold text-ink tabular-nums focus:outline-none"
                  />
                  <span className="text-[11px] text-ink-muted">
                    {t("JoinMe.peopleInclYou")}
                  </span>
                </div>
              </div>
            </div>

            {/* Bill Arrangement */}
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
                  const active = meetupBillStyle === preset.id;
                  const label = locale === "th" ? preset.labelTh : preset.labelEn;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setMeetupBillStyle(preset.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${
                        active
                          ? "border-2 border-ink bg-surface text-ink"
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
          </section>

          {/* 5. Language & Welcome Tags + Instant Join Toggle */}
          <section className="space-y-3">
            <div className="space-y-1.5">
              <span className="font-typewriter block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted">
                {t("JoinMe.languageWelcomeTags")}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {MEETUP_WELCOME_TAG_PRESETS.map((tag) => {
                  const pressed = meetupWelcomeTags.includes(tag.id);
                  const label = locale === "th" ? tag.labelTh : tag.labelEn;
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      aria-pressed={pressed}
                      onClick={() => toggleMeetupWelcomeTag(tag.id)}
                      className={`font-typewriter inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wide transition ${
                        pressed
                          ? "border-verde bg-verde text-white"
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

            <div className="flex items-center justify-between gap-3 border-t border-dashed border-border pt-3">
              <div className="flex items-center gap-2">
                <span className="text-base text-magenta" aria-hidden="true">
                  💬
                </span>
                <label
                  htmlFor={`${formId}-meetup-instant`}
                  className="cursor-pointer text-xs font-bold text-ink"
                >
                  {t("JoinMe.allowInstantJoin")}
                </label>
              </div>
              <button
                id={`${formId}-meetup-instant`}
                type="button"
                role="switch"
                aria-checked={meetupInstantJoin}
                onClick={() => setMeetupInstantJoin((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
                  meetupInstantJoin
                    ? "border-magenta bg-magenta"
                    : "border-border bg-kraft"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-surface shadow-sm transition-transform ${
                    meetupInstantJoin ? "translate-x-5.5" : "translate-x-1"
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

          {authLoading ? null : !user ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-surface-2 p-3.5">
              <p className="font-typewriter text-xs text-ink-muted">
                {t("JoinMe.signInToPost")}
              </p>
              <Link
                href="/login?next=%2Fjoin-me"
                onClick={() => dialogRef.current?.close()}
                className="font-typewriter rounded-lg border-2 border-ink bg-magenta px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-[2px_2px_0px_var(--ink)]"
              >
                {t("Nav.logIn")}
              </Link>
            </div>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="font-display inline-flex w-full items-center justify-center gap-2 rounded-lg bg-magenta px-5 py-3 text-sm font-bold text-white shadow-[0_3px_0_rgba(80,20,10,0.65)] transition hover:opacity-95 active:translate-y-0.5 disabled:opacity-60"
            >
              <PushPinIcon className="h-4 w-4" />
              <span>
                {submitting ? t("JoinMe.publishing") : t("JoinMe.pinMeetup")}
              </span>
            </button>
          )}
        </form>
      )}
    </dialog>
  );
}

export default JoinShareMeetupModal;
