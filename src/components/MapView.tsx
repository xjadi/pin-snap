"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import * as maplibregl from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { formatGemTip, type MapPin } from "@/lib/pin";
import {
  calculateCostPerPerson,
  calculateSpotsFilled,
  calculateSpotsRemaining,
  formatCategory,
  formatCurrencyAmount,
  formatMeetupVibe,
  formatScheduleRange,
  isPostFull,
  type JoinMePost,
} from "@/lib/joinMe";

// Centered on Thailand by default.
const THAILAND_CENTER = { lng: 100.5018, lat: 13.7563 };

interface MapViewProps {
  pins: MapPin[];
  joinMePosts?: JoinMePost[];
  draftMarker?: {
    lat: number;
    lng: number;
    label?: string;
    variant?: "pin" | "gem" | "join-me" | "share-cost" | "meetup";
  } | null;
  locale?: string;
  initialCenter?: [number, number];
  initialZoom?: number;
  onMapClick?: (lng: number, lat: number) => void;
  onPinClick?: (pin: MapPin) => void;
  onJoinMeClick?: (post: JoinMePost) => void;
  className?: string;
  flyTo?: { center: [number, number]; zoom?: number; nonce: number };
  fitBounds?: {
    bounds: [[number, number], [number, number]];
    nonce: number;
  };
}

// CARTO basemap styles. Since Aug 2026 CARTO watermarks raster (PNG) tiles
// served without an API key and is retiring the raster service, so we use
// their vector (GL) styles instead — sharper on retina, same cartography
// families (Voyager light / Dark Matter dark). An optional free key from
// https://carto.com/basemaps/apikey can be set via NEXT_PUBLIC_CARTO_API_KEY;
// CARTO plans to require it for vector too, so setting it is future-proof.
const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_API_KEY;

function basestyle(dark: boolean): string {
  const style = dark ? "dark-matter-gl-style" : "voyager-gl-style";
  const key = CARTO_KEY ? `?key=${encodeURIComponent(CARTO_KEY)}` : "";
  return `https://basemaps.cartocdn.com/gl/${style}/style.json${key}`;
}

const PIN_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 3l5 5-2 2-1.5-.5L14 13l1.5 5.5-1.5 1.5-4.5-4.5-5 5-1.5-1.5 5-5L3.5 9.5 5 8l5.5 1.5L14 6l-.5-1.5L15.5 3z"/></svg>`;
const GEM_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/></svg>`;
const JOIN_ME_SVG = `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;
const SHARE_COST_SVG = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/></svg>`;

export default function MapView({
  pins,
  joinMePosts = [],
  draftMarker = null,
  locale = "en",
  initialCenter,
  initialZoom = 5,
  onMapClick,
  onPinClick,
  onJoinMeClick,
  className = "h-[70vh] w-full",
  flyTo,
  fitBounds,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Record<string, maplibregl.Marker>>({});
  const pinDataRef = useRef<Record<string, MapPin>>({});
  const joinMeMarkersRef = useRef<Record<string, maplibregl.Marker>>({});
  const joinMeDataRef = useRef<Record<string, JoinMePost>>({});
  const draftMarkerRef = useRef<maplibregl.Marker | null>(null);
  const activePopupRef = useRef<maplibregl.Popup | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popupBoundRef = useRef<Set<string>>(new Set());
  const handlersRef = useRef({ onMapClick, onPinClick, onJoinMeClick });
  const [ready, setReady] = useState(false);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  function clearCloseTimer() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  useEffect(() => {
    handlersRef.current = { onMapClick, onPinClick, onJoinMeClick };
  }, [onMapClick, onPinClick, onJoinMeClick]);

  // Initialise the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    // Turbopack does not emit maplibre-gl's separate worker chunk, so the
    // default worker URL resolution 404s and vector basemaps hang silently.
    // Point maplibre at the worker files we serve from /public instead
    // (kept in sync by the postinstall script).
    if (typeof window !== "undefined") {
      maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
    }

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: basestyle(resolvedTheme === "dark"),
      center: (initialCenter ?? [
        THAILAND_CENTER.lng,
        THAILAND_CENTER.lat,
      ]) as [number, number],
      zoom: initialZoom,
      attributionControl: {
        compact: true,
        customAttribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      },
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      "bottom-right",
    );

    mapRef.current = map;

    map.on("click", (e: maplibregl.MapMouseEvent) => {
      handlersRef.current.onMapClick?.(e.lngLat.lng, e.lngLat.lat);
    });

    map.on("load", () => setReady(true));

    return () => {
      Object.values(markersRef.current).forEach((m) => m.remove());
      markersRef.current = {};
      Object.values(joinMeMarkersRef.current).forEach((m) => m.remove());
      joinMeMarkersRef.current = {};
      joinMeDataRef.current = {};
      draftMarkerRef.current?.remove();
      draftMarkerRef.current = null;
      popupBoundRef.current = new Set();
      clearCloseTimer();
      activePopupRef.current = null;
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap basemap when the theme changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const style = basestyle(isDark);
    map.setStyle(style);
  }, [isDark, ready]);

  // Fly to a requested location when flyTo.nonce changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !flyTo) return;
    map.flyTo({
      center: flyTo.center,
      zoom: flyTo.zoom ?? 14,
      duration: 800,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTo?.nonce, ready]);

  // Fit to a bounding box when fitBounds.nonce changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !fitBounds) return;
    map.fitBounds(fitBounds.bounds, {
      padding: 60,
      maxZoom: 14,
      duration: 800,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitBounds?.nonce, ready]);

  // Sync markers when pins change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    const popupHtmlInner = (pin: MapPin) => {
      const popupBg = isDark ? "#1e1914" : "#fbf8f0";
      const popupText = isDark ? "#f4eee1" : "#241e19";
      const popupMuted = isDark ? "#aba092" : "#6e6357";
      const popupSub = isDark ? "#2a231c" : "#ebe4d3";
      const gemColor = isDark ? "#e6b148" : "#b98222";
      const gemBadge = pin.is_hidden_gem
        ? `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;padding:2px 6px;border-radius:4px;background:${isDark ? "rgba(230,177,72,0.16)" : "rgba(185,130,34,0.13)"};font-family:monospace;font-size:10px;font-weight:700;letter-spacing:0.1em;color:${gemColor};"><span>✦ HIDDEN GEM</span><span>MEMBERS</span></div>`
        : "";
      const tipChips =
        pin.is_hidden_gem && pin.gem_tips?.length
          ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;">${pin.gem_tips
              .slice(0, 3)
              .map((tip) => {
                const f = formatGemTip(tip, locale);
                return `<span style="font-size:10px;font-weight:600;padding:1px 6px;border-radius:999px;background:${popupSub};color:${popupText};white-space:nowrap;">${escapeHtml(f.icon)} ${escapeHtml(f.label)}</span>`;
              })
              .join("")}</div>`
          : "";
      return `
        <div style="width:220px;overflow:hidden;border-radius:6px;background:${popupBg};padding:6px 6px 10px 6px;">
          ${gemBadge}
          <div style="height:118px;width:100%;background:${popupSub};overflow:hidden;border-radius:3px;">
            <img src="${escapeHtml(pin.photo_url)}" alt="pin" style="height:118px;width:100%;object-fit:cover;" onerror="this.style.opacity='0.2'" />
          </div>
          <div style="padding:6px 4px 0 4px;">
            <p style="margin:0;font-size:13px;font-weight:700;color:${popupText};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(pin.title || pin.owner_display_name || "Pinner")}</p>
            <p style="margin:2px 0 0 0;font-family:monospace;font-size:11px;color:${popupMuted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">📍 ${escapeHtml([pin.city, pin.country].filter(Boolean).join(", ") || "Pinned location")}</p>
            ${tipChips}
          </div>
        </div>
      `;
    };

    const stylePinEl = (el: HTMLElement, pin: MapPin) => {
      if (pin.is_hidden_gem) {
        el.className =
          "flex h-9 w-9 items-center justify-center rounded-lg border-2 border-white bg-sun text-white shadow-lg ring-2 ring-sun/45 transition hover:opacity-85 focus:outline-none";
        el.innerHTML = GEM_SVG;
        el.title = `Hidden Gem: ${pin.title || pin.city || "Secret spot"}`;
      } else {
        el.className =
          "flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-magenta text-white shadow-lg transition hover:opacity-85 focus:outline-none";
        el.innerHTML = PIN_SVG;
        el.title = pin.title || "Pin";
      }
    };

    const setUpMarker = (pin: MapPin) => {
      const el = document.createElement("button");
      el.type = "button";
      stylePinEl(el, pin);

      const popup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 24,
        maxWidth: "240px",
      }).setHTML(popupHtmlInner(pin));

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([pin.lng, pin.lat])
        .setPopup(popup)
        .addTo(map);

      const openPopup = () => {
        clearCloseTimer();
        if (activePopupRef.current && activePopupRef.current !== popup) {
          activePopupRef.current.remove();
        }
        if (!popup.isOpen()) {
          popup.addTo(map);
        }
        activePopupRef.current = popup;

        // Bind popup hover handlers once (after the element exists).
        if (!popupBoundRef.current.has(pin.id)) {
          const popupEl = popup.getElement();
          if (popupEl) {
            popupEl.addEventListener("mouseenter", clearCloseTimer);
            popupEl.addEventListener("mouseleave", () => {
              clearCloseTimer();
              closeTimerRef.current = setTimeout(() => {
                popup.remove();
                if (activePopupRef.current === popup) activePopupRef.current = null;
              }, 150);
            });
            popupBoundRef.current.add(pin.id);
          }
        }
      };

      el.addEventListener("mouseenter", openPopup);

      el.addEventListener("mouseleave", () => {
        clearCloseTimer();
        closeTimerRef.current = setTimeout(() => {
          popup.remove();
          if (activePopupRef.current === popup) activePopupRef.current = null;
        }, 150);
      });

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        clearCloseTimer();
        popup.remove();
        if (activePopupRef.current === popup) activePopupRef.current = null;
        handlersRef.current.onPinClick?.(pinDataRef.current[pin.id] ?? pin);
      });

      return marker;
    };

    // Remove stale markers.
    Object.entries(markersRef.current).forEach(([id, marker]) => {
      if (!pins.find((p) => p.id === id)) {
        marker.remove();
        delete markersRef.current[id];
        delete pinDataRef.current[id];
        popupBoundRef.current.delete(id);
      }
    });

    pins.forEach((pin) => {
      pinDataRef.current[pin.id] = pin;
      if (!markersRef.current[pin.id]) {
        markersRef.current[pin.id] = setUpMarker(pin);
      } else {
        const existing = markersRef.current[pin.id];
        existing.setLngLat([pin.lng, pin.lat]);
        stylePinEl(existing.getElement(), pin);
        existing.getPopup()?.setHTML(popupHtmlInner(pin));
      }
    });
  }, [pins, ready, isDark, locale]);

  // Sync "Join Me" (Share Cost & Social Meetup) markers with distinct Field Journal badges + dispatch popups.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    const popupHtmlJoinMe = (post: JoinMePost) => {
      const popupBg = isDark ? "#1e1711" : "#faf6ee";
      const popupText = isDark ? "#f6ede0" : "#2b2118";
      const popupMuted = isDark ? "#b09b82" : "#6e5d4f";
      const popupDivider = isDark ? "#3f3022" : "#d5cab2";
      const isShareCost = post.post_type === "share_cost";
      const full = isPostFull(post);
      const isOpen = post.status === "open" && !full;

      const accent = !isOpen
        ? isDark
          ? "#7c6a58"
          : "#6e5d4f"
        : isShareCost
          ? isDark
            ? "#d46947"
            : "#9e2a1c"
          : isDark
            ? "#4ea884"
            : "#365f4f";

      const badgeLabel = isShareCost
        ? locale === "th"
          ? "หารค่าทริป"
          : "SHARE COST"
        : locale === "th"
          ? "นัดเจอ"
          : "SOCIAL MEETUP";

      const statusLabel =
        post.status === "closed"
          ? locale === "th"
            ? "ปิดแล้ว"
            : "CLOSED"
          : full
            ? locale === "th"
              ? "เต็ม"
              : "FULL"
            : post.is_live_now
              ? "● LIVE"
              : locale === "th"
                ? "เปิดรับ"
                : "OPEN";

      const perPerson = isShareCost
        ? calculateCostPerPerson(post.total_cost, post.max_spots)
        : null;
      const spotsFilled = calculateSpotsFilled(post);
      const spotsLeft = calculateSpotsRemaining(post);
      const categoryInfo =
        isShareCost && post.category
          ? formatCategory(post.category, locale)
          : !isShareCost && post.vibe
            ? formatMeetupVibe(post.vibe, locale)
            : null;

      const location = [post.city, post.country].filter(Boolean).join(", ");
      const routeText =
        post.meeting_point && post.destination
          ? `${post.meeting_point} → ${post.destination}`
          : post.meeting_point || location || "City";
      const schedule = formatScheduleRange(post.start_date, post.end_date, locale);

      const splitRow =
        perPerson !== null
          ? `<div style="margin-top:6px;padding:4px 7px;border-radius:5px;border:1px solid ${isDark ? "rgba(78,168,132,0.4)" : "#b8ceb6"};background:${isDark ? "rgba(54,95,79,0.22)" : "#edf3ec"};display:flex;align-items:center;justify-content:space-between;gap:6px;font-family:monospace;font-size:11px;font-weight:700;color:${isDark ? "#7de0b7" : "#264d2d"};">
              <span>~${escapeHtml(formatCurrencyAmount(perPerson, post.currency, locale))}${locale === "th" ? "/คน" : "/person"}</span>
              ${post.max_spots ? `<span>${spotsFilled}/${post.max_spots}${spotsLeft !== null ? ` (${spotsLeft} ${locale === "th" ? "ว่าง" : "left"})` : ""}</span>` : ""}
            </div>`
          : post.max_spots
            ? `<div style="margin-top:6px;font-family:monospace;font-size:10px;font-weight:700;color:${accent};">👥 ${spotsFilled}/${post.max_spots} ${locale === "th" ? "ที่นั่ง" : "spots"}</div>`
            : "";

      const stampRow = categoryInfo
        ? `<div style="margin-top:4px;font-family:monospace;font-size:10px;font-weight:700;color:${popupMuted};">${escapeHtml(categoryInfo.icon)} ${escapeHtml(categoryInfo.label)}</div>`
        : "";

      const topBarStyle =
        isShareCost && isOpen
          ? `height:6px;width:100%;background:repeating-linear-gradient(-45deg,#9E2A1C 0px,#9E2A1C 8px,#FAF6EE 8px,#FAF6EE 14px,#1E3A5F 14px,#1E3A5F 22px,#FAF6EE 22px,#FAF6EE 28px);`
          : `height:5px;width:100%;background:${accent};`;

      return `
        <div style="width:244px;overflow:hidden;border-radius:6px;background:${popupBg};">
          <div style="${topBarStyle}"></div>
          <div style="padding:10px 11px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px;">
              <span style="font-family:monospace;font-size:10px;font-weight:700;letter-spacing:0.1em;color:${accent};">${escapeHtml(badgeLabel)}</span>
              <span style="font-family:monospace;font-size:9px;font-weight:700;letter-spacing:0.08em;padding:1px 5px;border:1px solid ${accent};border-radius:3px;color:${accent};">${escapeHtml(statusLabel)}</span>
            </div>
            <p style="margin:0;font-size:13px;font-weight:700;line-height:1.25;color:${popupText};display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(post.title)}</p>
            ${stampRow}
            ${splitRow}
            <p style="margin:6px 0 0 0;font-family:monospace;font-size:11px;color:${popupMuted};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">📍 ${escapeHtml(routeText)}</p>
            <p style="margin:2px 0 0 0;font-family:monospace;font-size:11px;font-weight:700;color:${popupText};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">📅 ${escapeHtml(schedule)}${post.schedule_note ? ` · ${escapeHtml(post.schedule_note)}` : ""}</p>
            <div style="margin-top:7px;padding-top:6px;border-top:1px dashed ${popupDivider};display:flex;align-items:center;justify-content:space-between;gap:6px;font-family:monospace;font-size:10px;color:${popupMuted};">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">@${escapeHtml(post.owner_display_name)}</span>
              <span style="flex-shrink:0;font-weight:700;color:${accent};">💬 ${post.reply_count}</span>
            </div>
          </div>
        </div>
      `;
    };

    const styleJoinMeEl = (el: HTMLElement, post: JoinMePost) => {
      const isShareCost = post.post_type === "share_cost";
      const full = isPostFull(post);
      const isOpen = post.status === "open" && !full;
      const perPerson = isShareCost
        ? calculateCostPerPerson(post.total_cost, post.max_spots)
        : null;

      if (isShareCost) {
        const priceChip =
          perPerson !== null
            ? `<span style="font-family:monospace;font-size:10px;font-weight:800;line-height:1;letter-spacing:-0.02em;white-space:nowrap;">${escapeHtml(formatCurrencyAmount(perPerson, post.currency, locale))}</span>`
            : "";
        el.className = `relative flex h-9 items-center justify-center gap-1 rounded-xl border-2 border-white px-2.5 text-white shadow-lg transition hover:opacity-90 focus:outline-none ${
          isOpen
            ? "bg-navy ring-2 ring-sun/60"
            : "bg-ink-muted ring-1 ring-ink-muted/35"
        }`;
        el.innerHTML = `${SHARE_COST_SVG}${priceChip}${
          post.is_live_now && isOpen
            ? '<span aria-hidden="true" class="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-500"></span>'
            : isOpen
              ? '<span aria-hidden="true" class="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-sun"></span>'
              : ""
        }`;
        el.title = `Share Cost: ${post.title}`;
        el.setAttribute("aria-label", `Share Cost: ${post.title}`);
      } else {
        el.className = `relative flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white text-white shadow-lg transition hover:opacity-85 focus:outline-none ${
          isOpen
            ? "bg-verde ring-2 ring-verde/45"
            : "bg-ink-muted ring-1 ring-ink-muted/35"
        }`;
        el.innerHTML = `${JOIN_ME_SVG}${
          post.is_live_now && isOpen
            ? '<span aria-hidden="true" class="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-500"></span>'
            : isOpen
              ? '<span aria-hidden="true" class="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-sun"></span>'
              : ""
        }`;
        el.title = `Social Meetup: ${post.title}`;
        el.setAttribute("aria-label", `Social Meetup: ${post.title}`);
      }
    };

    const setUpJoinMeMarker = (post: JoinMePost) => {
      const el = document.createElement("button");
      el.type = "button";
      styleJoinMeEl(el, post);

      const popup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 26,
        maxWidth: "260px",
      }).setHTML(popupHtmlJoinMe(post));

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([post.lng, post.lat])
        .setPopup(popup)
        .addTo(map);

      const boundKey = `jm:${post.id}`;

      const openPopup = () => {
        clearCloseTimer();
        if (activePopupRef.current && activePopupRef.current !== popup) {
          activePopupRef.current.remove();
        }
        if (!popup.isOpen()) {
          popup.addTo(map);
        }
        activePopupRef.current = popup;

        if (!popupBoundRef.current.has(boundKey)) {
          const popupEl = popup.getElement();
          if (popupEl) {
            popupEl.addEventListener("mouseenter", clearCloseTimer);
            popupEl.addEventListener("mouseleave", () => {
              clearCloseTimer();
              closeTimerRef.current = setTimeout(() => {
                popup.remove();
                if (activePopupRef.current === popup) activePopupRef.current = null;
              }, 150);
            });
            popupBoundRef.current.add(boundKey);
          }
        }
      };

      el.addEventListener("mouseenter", openPopup);

      el.addEventListener("mouseleave", () => {
        clearCloseTimer();
        closeTimerRef.current = setTimeout(() => {
          popup.remove();
          if (activePopupRef.current === popup) activePopupRef.current = null;
        }, 150);
      });

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        clearCloseTimer();
        popup.remove();
        if (activePopupRef.current === popup) activePopupRef.current = null;
        const latest = joinMeDataRef.current[post.id] ?? post;
        handlersRef.current.onJoinMeClick?.(latest);
      });

      return marker;
    };

    // Remove stale Join Me markers.
    Object.entries(joinMeMarkersRef.current).forEach(([id, marker]) => {
      if (!joinMePosts.find((p) => p.id === id)) {
        marker.remove();
        delete joinMeMarkersRef.current[id];
        delete joinMeDataRef.current[id];
        popupBoundRef.current.delete(`jm:${id}`);
      }
    });

    joinMePosts.forEach((post) => {
      joinMeDataRef.current[post.id] = post;
      if (!joinMeMarkersRef.current[post.id]) {
        joinMeMarkersRef.current[post.id] = setUpJoinMeMarker(post);
      } else {
        const existing = joinMeMarkersRef.current[post.id];
        existing.setLngLat([post.lng, post.lat]);
        styleJoinMeEl(existing.getElement(), post);
        existing.getPopup()?.setHTML(popupHtmlJoinMe(post));
      }
    });
  }, [joinMePosts, ready, isDark, locale]);

  // Sync optional draft marker (used when selecting a spot in Add Pin or Join Me composer).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    if (!draftMarker) {
      draftMarkerRef.current?.remove();
      draftMarkerRef.current = null;
      return;
    }

    const styleDraftEl = (el: HTMLElement) => {
      const variant = draftMarker.variant ?? "join-me";
      if (variant === "pin") {
        el.className =
          "flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-magenta text-white shadow-lg ring-4 ring-magenta/30";
        el.innerHTML = PIN_SVG;
      } else if (variant === "gem") {
        el.className =
          "flex h-10 w-10 items-center justify-center rounded-lg border-2 border-white bg-sun text-white shadow-lg ring-4 ring-sun/35";
        el.innerHTML = GEM_SVG;
      } else if (variant === "share-cost") {
        el.className =
          "flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white bg-navy text-white shadow-lg ring-4 ring-sun/45";
        el.innerHTML = SHARE_COST_SVG;
      } else {
        el.className =
          "flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white bg-verde text-white shadow-lg ring-4 ring-verde/30";
        el.innerHTML = JOIN_ME_SVG;
      }
    };

    if (!draftMarkerRef.current) {
      const el = document.createElement("div");
      styleDraftEl(el);
      draftMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([draftMarker.lng, draftMarker.lat])
        .addTo(map);
    } else {
      styleDraftEl(draftMarkerRef.current.getElement());
      draftMarkerRef.current.setLngLat([draftMarker.lng, draftMarker.lat]);
    }
  }, [draftMarker, ready]);

  void initialCenter;
  void initialZoom;
  return <div ref={containerRef} className={className} />;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}