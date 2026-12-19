import type { MapPin } from "@/lib/pin";

// ---------------------------------------------------------------------------
// 5-Tier PinSnap Traveler Ranking System
// Unlocking each rank requires BOTH minimum Pins AND minimum Country Stamps.
// ---------------------------------------------------------------------------

export type TravelerRankTierId =
  | "rookie"
  | "explorer"
  | "pathfinder"
  | "nomad"
  | "cartographer";

export type TravelerRankInkStyle =
  | "brown"
  | "navy"
  | "green"
  | "terracotta"
  | "gold";

export type TravelerRankIconKind =
  | "push_pin"
  | "compass"
  | "folded_map"
  | "propeller_plane"
  | "globe_crown";

export type TravelerRankShape = "circle" | "oct" | "rect";

export interface TravelerRankTierDef {
  id: TravelerRankTierId;
  level: 1 | 2 | 3 | 4 | 5;
  labelKey: "rookie" | "explorer" | "pathfinder" | "nomad" | "cartographer";
  pinnerLabelKey:
    | "rankRookie"
    | "rankExplorer"
    | "rankPathfinder"
    | "rankNomad"
    | "rankCartographer";
  subtitleKey?: "rookieSubtitle";
  criteriaKey:
    | "criteriaRookie"
    | "criteriaExplorer"
    | "criteriaPathfinder"
    | "criteriaNomad"
    | "criteriaCartographer";
  defaultLabel: string;
  pinsRangeLabel: string;
  minPins: number;
  maxPins: number | null;
  minCountries: number;
  inkStyle: TravelerRankInkStyle;
  inkClass:
    | "ink-stamp-brown"
    | "ink-stamp-navy"
    | "ink-stamp-green"
    | "ink-stamp-terracotta"
    | "ink-stamp-gold";
  badgeClass:
    | "rank-badge-rookie"
    | "rank-badge-explorer"
    | "rank-badge-pathfinder"
    | "rank-badge-nomad"
    | "rank-badge-cartographer";
  icon: TravelerRankIconKind;
  shape: TravelerRankShape;
}

export const TRAVELER_RANK_TIERS: readonly TravelerRankTierDef[] = [
  {
    id: "rookie",
    level: 1,
    labelKey: "rookie",
    pinnerLabelKey: "rankRookie",
    subtitleKey: "rookieSubtitle",
    criteriaKey: "criteriaRookie",
    defaultLabel: "Rookie Pinner",
    pinsRangeLabel: "1 – 10 Pins",
    minPins: 1,
    maxPins: 10,
    minCountries: 1,
    inkStyle: "brown",
    inkClass: "ink-stamp-brown",
    badgeClass: "rank-badge-rookie",
    icon: "push_pin",
    shape: "circle",
  },
  {
    id: "explorer",
    level: 2,
    labelKey: "explorer",
    pinnerLabelKey: "rankExplorer",
    criteriaKey: "criteriaExplorer",
    defaultLabel: "Field Explorer",
    pinsRangeLabel: "11 – 30 Pins",
    minPins: 11,
    maxPins: 30,
    minCountries: 3,
    inkStyle: "navy",
    inkClass: "ink-stamp-navy",
    badgeClass: "rank-badge-explorer",
    icon: "compass",
    shape: "oct",
  },
  {
    id: "pathfinder",
    level: 3,
    labelKey: "pathfinder",
    pinnerLabelKey: "rankPathfinder",
    criteriaKey: "criteriaPathfinder",
    defaultLabel: "Route Pathfinder",
    pinsRangeLabel: "31 – 75 Pins",
    minPins: 31,
    maxPins: 75,
    minCountries: 5,
    inkStyle: "green",
    inkClass: "ink-stamp-green",
    badgeClass: "rank-badge-pathfinder",
    icon: "folded_map",
    shape: "rect",
  },
  {
    id: "nomad",
    level: 4,
    labelKey: "nomad",
    pinnerLabelKey: "rankNomad",
    criteriaKey: "criteriaNomad",
    defaultLabel: "Horizon Nomad",
    pinsRangeLabel: "76 – 150 Pins",
    minPins: 76,
    maxPins: 150,
    minCountries: 10,
    inkStyle: "terracotta",
    inkClass: "ink-stamp-terracotta",
    badgeClass: "rank-badge-nomad",
    icon: "propeller_plane",
    shape: "circle",
  },
  {
    id: "cartographer",
    level: 5,
    labelKey: "cartographer",
    pinnerLabelKey: "rankCartographer",
    criteriaKey: "criteriaCartographer",
    defaultLabel: "Grand Cartographer",
    pinsRangeLabel: "150+ Pins",
    minPins: 150,
    maxPins: null,
    minCountries: 15,
    inkStyle: "gold",
    inkClass: "ink-stamp-gold",
    badgeClass: "rank-badge-cartographer",
    icon: "globe_crown",
    shape: "oct",
  },
] as const;

export function getTravelerRankTierById(
  id: TravelerRankTierId,
): TravelerRankTierDef {
  return (
    TRAVELER_RANK_TIERS.find((tier) => tier.id === id) ?? TRAVELER_RANK_TIERS[0]
  );
}

export interface TravelerRankEvaluation {
  pinCount: number;
  countryCount: number;
  currentRank: TravelerRankTierDef | null;
  displayRank: TravelerRankTierDef;
  unlockedTiers: TravelerRankTierDef[];
  nextRank: TravelerRankTierDef | null;
  pinsRemaining: number;
  countriesRemaining: number;
  progressPct: number;
  isMaxRank: boolean;
}

export function evaluateTravelerRank(
  pinCount: number,
  countryCount: number,
): TravelerRankEvaluation {
  const safePins = Math.max(
    0,
    Math.floor(Number.isFinite(pinCount) ? pinCount : 0),
  );
  const safeCountries = Math.max(
    0,
    Math.floor(Number.isFinite(countryCount) ? countryCount : 0),
  );

  const unlockedTiers = TRAVELER_RANK_TIERS.filter(
    (tier) => safePins >= tier.minPins && safeCountries >= tier.minCountries,
  );

  const currentRank =
    unlockedTiers.length > 0 ? unlockedTiers[unlockedTiers.length - 1] : null;
  const displayRank = currentRank ?? TRAVELER_RANK_TIERS[0];

  const nextRank =
    currentRank === null
      ? TRAVELER_RANK_TIERS[0]
      : (TRAVELER_RANK_TIERS.find((t) => t.level === currentRank.level + 1) ??
        null);

  const pinsRemaining = nextRank ? Math.max(0, nextRank.minPins - safePins) : 0;
  const countriesRemaining = nextRank
    ? Math.max(0, nextRank.minCountries - safeCountries)
    : 0;

  let progressPct = 100;
  if (nextRank) {
    const pinRatio = Math.min(1, safePins / Math.max(1, nextRank.minPins));
    const countryRatio = Math.min(
      1,
      safeCountries / Math.max(1, nextRank.minCountries),
    );
    const rawPct = Math.round(((pinRatio + countryRatio) / 2) * 100);
    const stillLocked = pinsRemaining > 0 || countriesRemaining > 0;
    progressPct = Math.max(0, Math.min(stillLocked ? 99 : 100, rawPct));
  }

  return {
    pinCount: safePins,
    countryCount: safeCountries,
    currentRank,
    displayRank,
    unlockedTiers,
    nextRank,
    pinsRemaining,
    countriesRemaining,
    progressPct,
    isMaxRank: nextRank === null,
  };
}

// ---------------------------------------------------------------------------
// Country Arrival Stamps derived from Traveler Pins
// ---------------------------------------------------------------------------

export interface CountryArrivalStamp {
  id: string;
  country: string;
  city: string;
  airportCode: string;
  dateLabel: string;
  pinCount: number;
  shape: "circle" | "oct";
  inkClass: "ink-stamp-terracotta" | "ink-stamp-navy";
}

const CITY_AIRPORT_CODES: Readonly<Record<string, string>> = {
  bangkok: "BKK",
  "chiang mai": "CNX",
  "chiang rai": "CEI",
  krabi: "KBV",
  phuket: "HKT",
  pattaya: "UTP",
  "koh samui": "USM",
  samui: "USM",
  vientiane: "VTE",
  "luang prabang": "LPQ",
  kyoto: "KIX",
  osaka: "KIX",
  tokyo: "NRT",
  sapporo: "CTS",
  fukuoka: "FUK",
  lisbon: "LIS",
  porto: "OPO",
  paris: "CDG",
  nice: "NCE",
  london: "LHR",
  edinburgh: "EDI",
  singapore: "SIN",
  seoul: "ICN",
  busan: "PUS",
  zurich: "ZRH",
  geneva: "GVA",
  "new york": "JFK",
  "san francisco": "SFO",
  "los angeles": "LAX",
  sydney: "SYD",
  melbourne: "MEL",
  taipei: "TPE",
  hanoi: "HAN",
  "ho chi minh": "SGN",
  "ho chi minh city": "SGN",
  "da nang": "DAD",
  bali: "DPS",
  denpasar: "DPS",
  jakarta: "CGK",
  "kuala lumpur": "KUL",
  penang: "PEN",
  manila: "MNL",
  rome: "FCO",
  milan: "MXP",
  barcelona: "BCN",
  madrid: "MAD",
  berlin: "BER",
  munich: "MUC",
  amsterdam: "AMS",
  stockholm: "ARN",
  auckland: "AKL",
  toronto: "YYZ",
  vancouver: "YVR",
  istanbul: "IST",
  "siem reap": "REP",
  "phnom penh": "PNH",
};

const COUNTRY_FALLBACK_CODES: Readonly<Record<string, string>> = {
  thailand: "BKK",
  laos: "VTE",
  japan: "NRT",
  portugal: "LIS",
  switzerland: "ZRH",
  "united states": "JFK",
  "united kingdom": "LHR",
  france: "CDG",
  germany: "BER",
  italy: "FCO",
  spain: "MAD",
  "south korea": "ICN",
  singapore: "SIN",
  australia: "SYD",
  canada: "YYZ",
  vietnam: "HAN",
  indonesia: "DPS",
  malaysia: "KUL",
  india: "DEL",
  brazil: "GRU",
  mexico: "MEX",
  netherlands: "AMS",
  sweden: "ARN",
  "new zealand": "AKL",
  philippines: "MNL",
  cambodia: "PNH",
  taiwan: "TPE",
};

const MONTHS_UPPER = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

function formatArrivalStampDate(raw: string | null | undefined): string {
  if (!raw) return "2026";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10).toUpperCase();
  const dd = String(d.getDate()).padStart(2, "0");
  return `${dd} ${MONTHS_UPPER[d.getMonth()]} ${d.getFullYear()}`;
}

function resolveAirportCode(city: string, country: string): string {
  const cleanCity = city.trim().toLowerCase();
  if (cleanCity && CITY_AIRPORT_CODES[cleanCity]) {
    return CITY_AIRPORT_CODES[cleanCity];
  }
  const cleanCountry = country.trim().toLowerCase();
  if (cleanCountry && COUNTRY_FALLBACK_CODES[cleanCountry]) {
    return COUNTRY_FALLBACK_CODES[cleanCountry];
  }
  const cityLetters = city.replace(/[^a-zA-Z]/g, "").toUpperCase();
  if (cityLetters.length >= 3) return cityLetters.slice(0, 3);
  const countryLetters = country.replace(/[^a-zA-Z]/g, "").toUpperCase();
  if (countryLetters.length >= 3) return countryLetters.slice(0, 3);
  return "PIN";
}

export function deriveCountryStamps(pins: readonly MapPin[]): CountryArrivalStamp[] {
  interface CountryBucket {
    country: string;
    city: string;
    earliestIso: string;
    pinCount: number;
  }

  const buckets = new Map<string, CountryBucket>();

  for (const pin of pins) {
    const cleanCountry = (pin.country ?? "").trim();
    if (!cleanCountry) continue;
    const key = cleanCountry.toLowerCase();
    const dateIso = pin.visited_at || pin.created_at || "";
    const cleanCity = (pin.city ?? "").trim();

    const existing = buckets.get(key);
    if (!existing) {
      buckets.set(key, {
        country: cleanCountry,
        city: cleanCity,
        earliestIso: dateIso,
        pinCount: 1,
      });
    } else {
      existing.pinCount += 1;
      if (!existing.city && cleanCity) {
        existing.city = cleanCity;
      }
      if (dateIso && (!existing.earliestIso || dateIso < existing.earliestIso)) {
        existing.earliestIso = dateIso;
        if (cleanCity) existing.city = cleanCity;
      }
    }
  }

  const sorted = Array.from(buckets.entries()).sort(([, a], [, b]) => {
    if (b.pinCount !== a.pinCount) return b.pinCount - a.pinCount;
    return a.earliestIso.localeCompare(b.earliestIso);
  });

  return sorted.map(([key, bucket], idx) => ({
    id: `country-${key.replace(/[^a-z0-9]+/g, "-")}`,
    country: bucket.country,
    city: bucket.city,
    airportCode: resolveAirportCode(bucket.city, bucket.country),
    dateLabel: formatArrivalStampDate(bucket.earliestIso),
    pinCount: bucket.pinCount,
    shape: idx % 2 === 0 ? "circle" : "oct",
    inkClass: idx % 2 === 0 ? "ink-stamp-terracotta" : "ink-stamp-navy",
  }));
}

// ---------------------------------------------------------------------------
// React 19 useSyncExternalStore helpers for stamped rank certificates
// ---------------------------------------------------------------------------

const STAMPED_RANKS_PREFIX = "pinsnap:stamped-ranks:";
export const EMPTY_STAMPED_RANKS: readonly TravelerRankTierId[] = [];

const VALID_TIER_IDS = new Set<TravelerRankTierId>([
  "rookie",
  "explorer",
  "pathfinder",
  "nomad",
  "cartographer",
]);

const stampedRanksCache = new Map<
  string,
  { raw: string | null; tiers: readonly TravelerRankTierId[] }
>();
const stampedRankListeners = new Set<() => void>();

function stampedRanksKey(userId: string): string {
  return `${STAMPED_RANKS_PREFIX}${userId}`;
}

function notifyStampedRankListeners(): void {
  for (const listener of stampedRankListeners) {
    listener();
  }
}

export function readStampedRanks(
  userId: string | null | undefined,
): readonly TravelerRankTierId[] {
  if (typeof window === "undefined" || !userId) {
    return EMPTY_STAMPED_RANKS;
  }
  const key = stampedRanksKey(userId);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = stampedRanksCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.tiers;
    }
    if (!raw) {
      stampedRanksCache.set(key, { raw: null, tiers: EMPTY_STAMPED_RANKS });
      return EMPTY_STAMPED_RANKS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      stampedRanksCache.set(key, { raw, tiers: EMPTY_STAMPED_RANKS });
      return EMPTY_STAMPED_RANKS;
    }
    const tiers = Array.from(
      new Set(
        parsed.filter(
          (x): x is TravelerRankTierId =>
            typeof x === "string" && VALID_TIER_IDS.has(x as TravelerRankTierId),
        ),
      ),
    );
    stampedRanksCache.set(key, { raw, tiers });
    return tiers;
  } catch {
    return EMPTY_STAMPED_RANKS;
  }
}

export function markRankStamped(
  userId: string,
  tierId: TravelerRankTierId,
): void {
  if (typeof window === "undefined" || !userId) return;
  const key = stampedRanksKey(userId);
  const current = readStampedRanks(userId);
  if (current.includes(tierId)) return;
  const next: TravelerRankTierId[] = [...current, tierId];
  try {
    const raw = JSON.stringify(next);
    window.localStorage.setItem(key, raw);
    stampedRanksCache.set(key, { raw, tiers: next });
    notifyStampedRankListeners();
  } catch {
    // Ignore quota / private-mode errors
  }
}

export function subscribeStampedRanks(listener: () => void): () => void {
  stampedRankListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      stampedRankListeners.delete(listener);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(STAMPED_RANKS_PREFIX)) {
      stampedRanksCache.clear();
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    stampedRankListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}
