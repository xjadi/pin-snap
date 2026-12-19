import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types";
import { ANONYMOUS } from "@/lib/constants";
import {
  DEFAULT_NATIONALITY,
  FULL_PROFILE_COLUMNS,
  LEGACY_PROFILE_COLUMNS,
  NATIONALITIES,
  TRAVEL_INTERESTS,
  getNationalityByNameOrCode,
  isMissingProfileColumnError,
  normalizeProfilePassport,
  type GenderOption,
  type NationalityOption,
  type RawProfileRow,
} from "@/lib/profilePassport";

import {
  TRAVELER_RANK_TIERS,
  evaluateTravelerRank,
  type TravelerRankIconKind,
  type TravelerRankTierId,
} from "@/lib/travelerRanks";

// ---------------------------------------------------------------------------
// Traveler Rank Micro-Badges (5-Tier System)
// ---------------------------------------------------------------------------

export type TravelerRankTier = TravelerRankTierId;

export interface TravelerRankInfo {
  tier: TravelerRankTier;
  level: 1 | 2 | 3 | 4 | 5;
  labelKey:
    | "rankRookie"
    | "rankExplorer"
    | "rankPathfinder"
    | "rankNomad"
    | "rankCartographer";
  defaultLabel: string;
  count: number;
  badgeClass:
    | "rank-badge-rookie"
    | "rank-badge-explorer"
    | "rank-badge-pathfinder"
    | "rank-badge-nomad"
    | "rank-badge-cartographer";
  inkClass:
    | "ink-stamp-brown"
    | "ink-stamp-navy"
    | "ink-stamp-green"
    | "ink-stamp-terracotta"
    | "ink-stamp-gold";
  icon: TravelerRankIconKind;
}

export function computeTravelerRank(
  pinCount: number,
  countryCount?: number,
): TravelerRankInfo {
  const count = Math.max(
    0,
    Math.floor(Number.isFinite(pinCount) ? pinCount : 0),
  );

  let chosen = TRAVELER_RANK_TIERS[0];

  if (typeof countryCount === "number" && Number.isFinite(countryCount)) {
    chosen = evaluateTravelerRank(count, countryCount).displayRank;
  } else {
    for (const tier of TRAVELER_RANK_TIERS) {
      if (count >= tier.minPins) {
        chosen = tier;
      }
    }
  }

  return {
    tier: chosen.id,
    level: chosen.level,
    labelKey: chosen.pinnerLabelKey,
    defaultLabel: chosen.defaultLabel.toUpperCase(),
    count,
    badgeClass: chosen.badgeClass,
    inkClass: chosen.inkClass,
    icon: chosen.icon,
  };
}

// ---------------------------------------------------------------------------
// Country Flag Fallbacks (extends NATIONALITIES with Laos & extra countries)
// ---------------------------------------------------------------------------

export const COUNTRY_FLAG_FALLBACKS: Readonly<Record<string, NationalityOption>> = {
  LA: {
    code: "LA",
    name: "Lao",
    countryName: "Laos",
    nameTh: "ลาว",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#CE1126" },
      { tag: "rect", x: 0, y: 6, width: 36, height: 12, fill: "#002868" },
      { tag: "circle", cx: 18, cy: 12, r: 4.6, fill: "#FFFFFF" },
    ],
  },
  KH: {
    code: "KH",
    name: "Cambodian",
    countryName: "Cambodia",
    nameTh: "กัมพูชา",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#032EA1" },
      { tag: "rect", x: 0, y: 6, width: 36, height: 12, fill: "#E00025" },
      { tag: "rect", x: 13, y: 12.5, width: 10, height: 3, fill: "#FFFFFF" },
      { tag: "rect", x: 14.5, y: 10, width: 1.8, height: 2.5, fill: "#FFFFFF" },
      { tag: "rect", x: 17.1, y: 8.5, width: 1.8, height: 4, fill: "#FFFFFF" },
      { tag: "rect", x: 19.7, y: 10, width: 1.8, height: 2.5, fill: "#FFFFFF" },
    ],
  },
  TW: {
    code: "TW",
    name: "Taiwanese",
    countryName: "Taiwan",
    nameTh: "ไต้หวัน",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#FE0000" },
      { tag: "rect", x: 0, y: 0, width: 18, height: 12, fill: "#000095" },
      { tag: "circle", cx: 9, cy: 6, r: 3.1, fill: "#FFFFFF" },
      { tag: "circle", cx: 9, cy: 6, r: 2.1, fill: "#000095" },
      { tag: "circle", cx: 9, cy: 6, r: 1.6, fill: "#FFFFFF" },
    ],
  },
  NO: {
    code: "NO",
    name: "Norwegian",
    countryName: "Norway",
    nameTh: "นอร์เวย์",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#BA0C2F" },
      { tag: "rect", x: 9.5, y: 0, width: 6, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 9, width: 36, height: 6, fill: "#FFFFFF" },
      { tag: "rect", x: 11, y: 0, width: 3, height: 24, fill: "#00205B" },
      { tag: "rect", x: 0, y: 10.5, width: 36, height: 3, fill: "#00205B" },
    ],
  },
  DK: {
    code: "DK",
    name: "Danish",
    countryName: "Denmark",
    nameTh: "เดนมาร์ก",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#C8102E" },
      { tag: "rect", x: 10.5, y: 0, width: 3.6, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 10.2, width: 36, height: 3.6, fill: "#FFFFFF" },
    ],
  },
  CN: {
    code: "CN",
    name: "Chinese",
    countryName: "China",
    nameTh: "จีน",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#DE2910" },
      {
        tag: "polygon",
        points:
          "7,3.5 7.9,6.2 10.7,6.2 8.4,7.8 9.3,10.5 7,8.9 4.7,10.5 5.6,7.8 3.3,6.2 6.1,6.2",
        fill: "#FFDE00",
      },
      { tag: "circle", cx: 12.6, cy: 3.6, r: 0.75, fill: "#FFDE00" },
      { tag: "circle", cx: 14.3, cy: 5.7, r: 0.75, fill: "#FFDE00" },
      { tag: "circle", cx: 14.3, cy: 8.4, r: 0.75, fill: "#FFDE00" },
      { tag: "circle", cx: 12.6, cy: 10.5, r: 0.75, fill: "#FFDE00" },
    ],
  },
  TR: {
    code: "TR",
    name: "Turkish",
    countryName: "Turkey",
    nameTh: "ตุรกี",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#E30A17" },
      { tag: "circle", cx: 14, cy: 12, r: 5.5, fill: "#FFFFFF" },
      { tag: "circle", cx: 15.6, cy: 12, r: 4.4, fill: "#E30A17" },
      {
        tag: "polygon",
        points:
          "21.5,9.5 22.3,11.3 24.2,11.3 22.7,12.5 23.3,14.3 21.5,13.2 19.8,14.3 20.4,12.5 18.8,11.3 20.8,11.3",
        fill: "#FFFFFF",
      },
    ],
  },
};

const ALL_FLAG_OPTIONS: readonly NationalityOption[] = [
  ...NATIONALITIES,
  ...Object.values(COUNTRY_FLAG_FALLBACKS),
];

export function findCountryFlagOption(
  value: string | null | undefined,
): NationalityOption | null {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  return (
    ALL_FLAG_OPTIONS.find(
      (opt) =>
        opt.code.toLowerCase() === lower ||
        opt.countryName.toLowerCase() === lower ||
        opt.name.toLowerCase() === lower ||
        opt.nameTh === trimmed,
    ) ?? null
  );
}

export function getCountryFlagOption(
  value: string | null | undefined,
): NationalityOption {
  return findCountryFlagOption(value) ?? DEFAULT_NATIONALITY;
}

export function getCountryDisplayName(
  countryName: string,
  locale?: string,
): string {
  const opt = findCountryFlagOption(countryName);
  if (!opt) return countryName;
  return locale === "th" ? opt.nameTh : opt.countryName;
}

// ---------------------------------------------------------------------------
// Connection Types & Handle Helper
// ---------------------------------------------------------------------------

export type PinnerConnectionDbStatus = "pending" | "accepted" | "declined";

export type PinnerConnectionStatus =
  | "none"
  | "outgoing_pending"
  | "incoming_pending"
  | "connected";

export interface PinnerConnectionRow {
  id: string;
  requester_id: string;
  recipient_id: string;
  status: PinnerConnectionDbStatus;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface ConnectionEntry {
  status: PinnerConnectionStatus;
  connectionId?: string;
  note?: string;
  createdAt?: string;
}

export type ConnectionMap = Record<string, ConnectionEntry>;

export interface DirectoryPinner {
  id: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  gender: GenderOption;
  nationality: string;
  nationalityCode: string;
  bio: string;
  travelInterests: string[];
  pinCount: number;
  countryCount: number;
  stampCount: number;
  latestCity: string;
  latestCountry: string;
  latestPinAt: string | null;
  isOnlineRecent: boolean;
  countries: string[];
  recommendationReasonKey?:
    | "recommendedMutual"
    | "recommendedSharedInterest"
    | "recommendedExplore";
  recommendationMeta?: string;
}

export interface IncomingPinnerRequest {
  connectionId: string;
  pinner: DirectoryPinner;
  note: string;
  createdAt: string;
}

export interface PinnersDirectoryPayload {
  currentUserId: string | null;
  currentUserCountry: string | null;
  incomingRequests: IncomingPinnerRequest[];
  myPinners: DirectoryPinner[];
  discoverPinners: DirectoryPinner[];
  connectionMap: ConnectionMap;
  availableCountries: string[];
}

function slugifyHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
}

export function buildPinnerHandle(
  displayName: string,
  customTravelerId?: string,
  id?: string,
): string {
  const custom = (customTravelerId ?? "").trim();
  if (custom.startsWith("@")) {
    const slug = slugifyHandle(custom);
    if (slug) return `@${slug}`;
  }
  const fromName = slugifyHandle(displayName);
  if (fromName) return `@${fromName}`;
  const fromCustom = slugifyHandle(custom);
  if (fromCustom) return `@${fromCustom}`;
  const shortId = (id ?? "traveler").replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toLowerCase();
  return `@pinner_${shortId || "guest"}`;
}

export function getConnectionStatusMap(
  rows: readonly PinnerConnectionRow[],
  currentUserId: string,
): ConnectionMap {
  const map: ConnectionMap = {};
  if (!currentUserId) return map;

  for (const row of rows) {
    const isRequester = row.requester_id === currentUserId;
    const isRecipient = row.recipient_id === currentUserId;
    if (!isRequester && !isRecipient) continue;

    const peerId = isRequester ? row.recipient_id : row.requester_id;
    const existing = map[peerId];

    if (row.status === "accepted") {
      map[peerId] = {
        status: "connected",
        connectionId: row.id,
        note: row.note,
        createdAt: row.created_at,
      };
      continue;
    }

    if (row.status === "pending") {
      if (existing?.status === "connected") continue;
      // Incoming pending takes priority over outgoing pending if both exist
      const nextStatus: PinnerConnectionStatus = isRecipient
        ? "incoming_pending"
        : "outgoing_pending";
      if (existing?.status === "incoming_pending" && nextStatus === "outgoing_pending") {
        continue;
      }
      map[peerId] = {
        status: nextStatus,
        connectionId: row.id,
        note: row.note,
        createdAt: row.created_at,
      };
    }
  }

  return map;
}

// ---------------------------------------------------------------------------
// Missing-Table Guard & Resilient localStorage Fallback
// ---------------------------------------------------------------------------

export function isMissingPinnerConnectionsTableError(
  err: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!err) return false;
  const code = err.code ?? "";
  const msg = err.message ?? "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /relation .*pinner_connections.* does not exist/i.test(msg) ||
    /Could not find the table .*pinner_connections/i.test(msg) ||
    /Could not find the table/i.test(msg)
  );
}

const LOCAL_CONNECTIONS_PREFIX = "pinsnap_pinner_connections_v1_";
export const EMPTY_LOCAL_CONNECTIONS: readonly PinnerConnectionRow[] = [];

const localSnapshotCache = new Map<
  string,
  { raw: string | null; rows: readonly PinnerConnectionRow[] }
>();
const localListeners = new Set<() => void>();

function localConnectionsKey(userId: string): string {
  return `${LOCAL_CONNECTIONS_PREFIX}${userId}`;
}

function notifyLocalConnectionListeners(): void {
  for (const listener of localListeners) {
    listener();
  }
}

export function readLocalPinnerConnections(
  userId: string | null | undefined,
): readonly PinnerConnectionRow[] {
  if (typeof window === "undefined" || !userId) {
    return EMPTY_LOCAL_CONNECTIONS;
  }
  const key = localConnectionsKey(userId);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = localSnapshotCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.rows;
    }
    if (!raw) {
      localSnapshotCache.set(key, { raw: null, rows: EMPTY_LOCAL_CONNECTIONS });
      return EMPTY_LOCAL_CONNECTIONS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localSnapshotCache.set(key, { raw, rows: EMPTY_LOCAL_CONNECTIONS });
      return EMPTY_LOCAL_CONNECTIONS;
    }
    const rows = parsed.filter(
      (r): r is PinnerConnectionRow =>
        Boolean(r) &&
        typeof r.id === "string" &&
        typeof r.requester_id === "string" &&
        typeof r.recipient_id === "string" &&
        (r.status === "pending" || r.status === "accepted" || r.status === "declined"),
    );
    localSnapshotCache.set(key, { raw, rows });
    return rows;
  } catch {
    return EMPTY_LOCAL_CONNECTIONS;
  }
}

function writeLocalPinnerConnections(
  userId: string,
  rows: readonly PinnerConnectionRow[],
): void {
  if (typeof window === "undefined" || !userId) return;
  const key = localConnectionsKey(userId);
  try {
    const raw = JSON.stringify(rows);
    window.localStorage.setItem(key, raw);
    localSnapshotCache.set(key, { raw, rows: [...rows] });
    notifyLocalConnectionListeners();
  } catch {
    // Ignore private-mode / quota errors
  }
}

export function subscribeLocalPinnerConnections(listener: () => void): () => void {
  localListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      localListeners.delete(listener);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(LOCAL_CONNECTIONS_PREFIX)) {
      localSnapshotCache.clear();
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    localListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

export function mergeConnectionMaps(
  serverMap: ConnectionMap,
  localRows: readonly PinnerConnectionRow[],
  currentUserId: string | null | undefined,
): ConnectionMap {
  if (!currentUserId || localRows.length === 0) {
    return serverMap;
  }

  const merged: ConnectionMap = { ...serverMap };
  const localMap = getConnectionStatusMap(localRows, currentUserId);

  for (const [peerId, entry] of Object.entries(localMap)) {
    const existing = merged[peerId];
    if (existing?.status === "connected") continue;
    if (
      entry.status === "connected" ||
      !existing ||
      existing.status === "none" ||
      (existing.status === "outgoing_pending" && entry.status === "incoming_pending")
    ) {
      merged[peerId] = entry;
    }
  }

  // Honor local declines in fallback mode so declined requests stay cleared
  for (const row of localRows) {
    if (row.status !== "declined") continue;
    if (row.recipient_id === currentUserId) {
      const peerId = row.requester_id;
      if (merged[peerId]?.status === "incoming_pending") {
        delete merged[peerId];
      }
    }
  }

  return merged;
}

// ---------------------------------------------------------------------------
// Supabase Queries & Mutations
// ---------------------------------------------------------------------------

const CONNECTION_COLUMNS =
  "id, requester_id, recipient_id, status, note, created_at, updated_at";

export async function fetchPinnerConnections(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<{ rows: PinnerConnectionRow[]; usedFallback: boolean }> {
  if (!userId) {
    return { rows: [], usedFallback: false };
  }

  const res = await supabase
    .from("pinner_connections")
    .select(CONNECTION_COLUMNS)
    .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
    .order("created_at", { ascending: false });

  if (res.error) {
    if (isMissingPinnerConnectionsTableError(res.error)) {
      return { rows: [], usedFallback: true };
    }
    return { rows: [], usedFallback: false };
  }

  return {
    rows: (res.data ?? []) as unknown as PinnerConnectionRow[],
    usedFallback: false,
  };
}

export async function sendPinnerRequest(
  supabase: SupabaseClient<Database>,
  requesterId: string,
  recipientId: string,
  note = "",
): Promise<{
  ok: boolean;
  connection?: PinnerConnectionRow;
  usedFallback?: boolean;
  error?: string;
}> {
  if (!requesterId || !recipientId || requesterId === recipientId) {
    return { ok: false, error: "Invalid connection target." };
  }

  const now = new Date().toISOString();
  const cleanNote = note.trim().slice(0, 280);

  const res = await supabase
    .from("pinner_connections")
    .upsert(
      {
        requester_id: requesterId,
        recipient_id: recipientId,
        status: "pending",
        note: cleanNote,
        updated_at: now,
      },
      { onConflict: "requester_id,recipient_id" },
    )
    .select(CONNECTION_COLUMNS)
    .single();

  if (!res.error && res.data) {
    return {
      ok: true,
      connection: res.data as unknown as PinnerConnectionRow,
      usedFallback: false,
    };
  }

  if (isMissingPinnerConnectionsTableError(res.error)) {
    const fallbackRow: PinnerConnectionRow = {
      id: `local-${requesterId}-${recipientId}`,
      requester_id: requesterId,
      recipient_id: recipientId,
      status: "pending",
      note: cleanNote,
      created_at: now,
      updated_at: now,
    };
    const existing = readLocalPinnerConnections(requesterId).filter(
      (r) => !(r.requester_id === requesterId && r.recipient_id === recipientId),
    );
    writeLocalPinnerConnections(requesterId, [fallbackRow, ...existing]);
    return {
      ok: true,
      connection: fallbackRow,
      usedFallback: true,
    };
  }

  return {
    ok: false,
    error: res.error?.message ?? "Could not send request.",
  };
}

export async function respondToPinnerRequest(
  supabase: SupabaseClient<Database>,
  params: {
    connectionId?: string;
    currentUserId: string;
    requesterId: string;
    decision: "accepted" | "declined";
  },
): Promise<{ ok: boolean; usedFallback?: boolean; error?: string }> {
  const { connectionId, currentUserId, requesterId, decision } = params;
  if (!currentUserId || !requesterId) {
    return { ok: false, error: "Invalid request parameters." };
  }

  const now = new Date().toISOString();
  const isLocalId = Boolean(connectionId && connectionId.startsWith("local-"));

  if (!isLocalId) {
    const query = supabase
      .from("pinner_connections")
      .update({ status: decision, updated_at: now });

    const res = connectionId
      ? await query.eq("id", connectionId)
      : await query
          .eq("requester_id", requesterId)
          .eq("recipient_id", currentUserId);

    if (!res.error) {
      return { ok: true, usedFallback: false };
    }

    if (!isMissingPinnerConnectionsTableError(res.error)) {
      return { ok: false, error: res.error.message };
    }
  }

  const existing = readLocalPinnerConnections(currentUserId);
  const filtered = existing.filter(
    (r) =>
      !(
        (connectionId && r.id === connectionId) ||
        (r.requester_id === requesterId && r.recipient_id === currentUserId)
      ),
  );
  const updatedRow: PinnerConnectionRow = {
    id: connectionId || `local-${requesterId}-${currentUserId}`,
    requester_id: requesterId,
    recipient_id: currentUserId,
    status: decision,
    note: "",
    created_at: now,
    updated_at: now,
  };
  writeLocalPinnerConnections(currentUserId, [updatedRow, ...filtered]);
  return { ok: true, usedFallback: true };
}

// ---------------------------------------------------------------------------
// Directory Aggregation (Server + Client safe)
// ---------------------------------------------------------------------------

interface LightweightPinRow {
  id: string;
  user_id: string;
  city: string | null;
  country: string | null;
  created_at: string;
  visited_at: string | null;
  is_hidden_gem?: boolean | null;
}

const FEATURED_COUNTRIES = ["Thailand", "Laos", "Japan"] as const;
const ONLINE_RECENT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

const INTEREST_LABEL_MAP: Record<string, string> = Object.fromEntries(
  TRAVEL_INTERESTS.map((item) => [item.id, item.defaultLabel]),
);

function computeUnlockedStampCount(stats: {
  pinCount: number;
  hiddenGemCount: number;
  joinMeCount: number;
  cityCount: number;
  countryCount: number;
}): number {
  let count = 0;
  if (stats.pinCount >= 1) count += 1;
  if (stats.hiddenGemCount >= 1) count += 1;
  if (stats.joinMeCount >= 1) count += 1;
  if (stats.cityCount >= 3) count += 1;
  if (stats.countryCount >= 2) count += 1;
  if (stats.hiddenGemCount >= 3) count += 1;
  return count;
}

function addUniqueCountry(target: string[], seenLower: Set<string>, raw: string | null | undefined): void {
  const clean = (raw ?? "").trim();
  if (!clean) return;
  const key = clean.toLowerCase();
  if (seenLower.has(key)) return;
  seenLower.add(key);
  target.push(clean);
}

export async function fetchPinnersDirectoryData(
  supabase: SupabaseClient<Database>,
  currentUserId: string | null,
): Promise<PinnersDirectoryPayload> {
  const fetchProfiles = async () => {
    let res = await supabase
      .from("profiles")
      .select(FULL_PROFILE_COLUMNS)
      .order("created_at", { ascending: false });

    if (res.error && isMissingProfileColumnError(res.error)) {
      const legacyRes = await supabase
        .from("profiles")
        .select(LEGACY_PROFILE_COLUMNS)
        .order("created_at", { ascending: false });
      res = legacyRes as unknown as typeof res;
    }

    return ((res.data ?? []) as unknown as RawProfileRow[]).map(
      normalizeProfilePassport,
    );
  };

  const fetchLightweightPins = async (): Promise<LightweightPinRow[]> => {
    let res = await supabase
      .from("pins")
      .select("id, user_id, city, country, created_at, visited_at, is_hidden_gem")
      .order("created_at", { ascending: false });

    if (
      res.error &&
      (res.error.code === "42703" ||
        res.error.code === "PGRST204" ||
        res.error.message.includes("is_hidden_gem"))
    ) {
      const legacyRes = await supabase
        .from("pins")
        .select("id, user_id, city, country, created_at, visited_at")
        .order("created_at", { ascending: false });
      res = legacyRes as unknown as typeof res;
    }

    const rows = (res.data ?? []) as unknown as LightweightPinRow[];
    return currentUserId ? rows : rows.filter((r) => !r.is_hidden_gem);
  };

  const fetchJoinMeUserCounts = async (): Promise<Map<string, number>> => {
    const counts = new Map<string, number>();
    const res = await supabase.from("join_me_posts").select("user_id");
    if (res.error || !res.data) return counts;
    for (const row of res.data) {
      const uid = row.user_id as unknown as string;
      if (uid) counts.set(uid, (counts.get(uid) ?? 0) + 1);
    }
    return counts;
  };

  const [profiles, pins, joinMeCounts, connectionsRes] = await Promise.all([
    fetchProfiles(),
    fetchLightweightPins(),
    fetchJoinMeUserCounts(),
    currentUserId
      ? fetchPinnerConnections(supabase, currentUserId)
      : Promise.resolve({ rows: [] as PinnerConnectionRow[], usedFallback: false }),
  ]);

  // Aggregate pin stats per user
  interface UserPinStats {
    pinCount: number;
    hiddenGemCount: number;
    visitedCountries: string[];
    visitedCountriesLower: Set<string>;
    citiesLower: Set<string>;
    latestCity: string;
    latestCountry: string;
    latestPinAt: string | null;
  }

  const statsByUser = new Map<string, UserPinStats>();
  for (const pin of pins) {
    let entry = statsByUser.get(pin.user_id);
    if (!entry) {
      entry = {
        pinCount: 0,
        hiddenGemCount: 0,
        visitedCountries: [],
        visitedCountriesLower: new Set<string>(),
        citiesLower: new Set<string>(),
        latestCity: (pin.city ?? "").trim(),
        latestCountry: (pin.country ?? "").trim(),
        latestPinAt: pin.created_at ?? null,
      };
      statsByUser.set(pin.user_id, entry);
    }
    entry.pinCount += 1;
    if (pin.is_hidden_gem) entry.hiddenGemCount += 1;
    addUniqueCountry(entry.visitedCountries, entry.visitedCountriesLower, pin.country);
    const cityClean = (pin.city ?? "").trim().toLowerCase();
    if (cityClean) entry.citiesLower.add(cityClean);
  }

  const currentProfile = currentUserId
    ? profiles.find((p) => p.id === currentUserId) ?? null
    : null;
  const currentUserStats = currentUserId
    ? statsByUser.get(currentUserId) ?? null
    : null;
  const currentUserHomeCountry = currentProfile
    ? getNationalityByNameOrCode(currentProfile.nationality).countryName
    : null;
  const currentUserCountry =
    currentUserStats?.latestCountry || currentUserHomeCountry || null;
  const currentUserCountriesLower = new Set<string>(
    currentUserStats?.visitedCountriesLower ?? [],
  );
  if (currentUserHomeCountry) {
    currentUserCountriesLower.add(currentUserHomeCountry.toLowerCase());
  }
  const currentUserInterests = new Set<string>(
    currentProfile?.travel_interests ?? [],
  );

  const connectionMap = currentUserId
    ? getConnectionStatusMap(connectionsRes.rows, currentUserId)
    : {};

  const nowMs = Date.now();
  const directoryById = new Map<string, DirectoryPinner>();
  const availableCountries: string[] = [...FEATURED_COUNTRIES];
  const availableCountriesLower = new Set<string>(
    FEATURED_COUNTRIES.map((c) => c.toLowerCase()),
  );

  for (const profile of profiles) {
    if (profile.id === currentUserId) continue;
    if (!profile.display_name || profile.display_name === ANONYMOUS) continue;

    const stats = statsByUser.get(profile.id);
    const natOption = getNationalityByNameOrCode(profile.nationality);
    const countries: string[] = [];
    const countriesLower = new Set<string>();
    addUniqueCountry(countries, countriesLower, natOption.countryName);
    for (const c of stats?.visitedCountries ?? []) {
      addUniqueCountry(countries, countriesLower, c);
    }
    for (const c of countries) {
      addUniqueCountry(availableCountries, availableCountriesLower, c);
    }

    const latestPinMs = stats?.latestPinAt ? Date.parse(stats.latestPinAt) : NaN;
    const isOnlineRecent =
      Number.isFinite(latestPinMs) && nowMs - latestPinMs <= ONLINE_RECENT_WINDOW_MS;

    const pinCount = stats?.pinCount ?? 0;
    const countryCount = stats?.visitedCountries.length ?? 0;
    const stampCount = computeUnlockedStampCount({
      pinCount,
      hiddenGemCount: stats?.hiddenGemCount ?? 0,
      joinMeCount: joinMeCounts.get(profile.id) ?? 0,
      cityCount: stats?.citiesLower.size ?? 0,
      countryCount,
    });

    // Compute smart recommendation reason
    let recommendationReasonKey: DirectoryPinner["recommendationReasonKey"];
    let recommendationMeta: string | undefined;

    const sharedCountry = (stats?.visitedCountries ?? []).find((c) =>
      currentUserCountriesLower.has(c.toLowerCase()),
    );
    const sharedInterest = profile.travel_interests.find((interest) =>
      currentUserInterests.has(interest),
    );

    if (sharedCountry) {
      recommendationReasonKey = "recommendedMutual";
      recommendationMeta = sharedCountry;
    } else if (sharedInterest) {
      recommendationReasonKey = "recommendedSharedInterest";
      recommendationMeta = INTEREST_LABEL_MAP[sharedInterest] ?? sharedInterest;
    } else {
      recommendationReasonKey = "recommendedExplore";
      recommendationMeta = stats?.latestCountry || natOption.countryName;
    }

    const pinner: DirectoryPinner = {
      id: profile.id,
      displayName: profile.display_name,
      handle: buildPinnerHandle(
        profile.display_name,
        profile.custom_traveler_id,
        profile.id,
      ),
      avatarUrl: profile.avatar_url,
      gender: profile.gender,
      nationality: natOption.name,
      nationalityCode: natOption.code,
      bio: profile.bio,
      travelInterests: profile.travel_interests,
      pinCount,
      countryCount,
      stampCount,
      latestCity: stats?.latestCity ?? "",
      latestCountry: stats?.latestCountry ?? "",
      latestPinAt: stats?.latestPinAt ?? null,
      isOnlineRecent,
      countries,
      recommendationReasonKey,
      recommendationMeta,
    };

    directoryById.set(profile.id, pinner);
  }

  const incomingRequests: IncomingPinnerRequest[] = [];
  const myPinners: DirectoryPinner[] = [];
  const discoverPinners: DirectoryPinner[] = [];

  for (const pinner of directoryById.values()) {
    const conn = connectionMap[pinner.id];
    if (conn?.status === "connected") {
      myPinners.push(pinner);
      continue;
    }
    if (conn?.status === "incoming_pending") {
      incomingRequests.push({
        connectionId: conn.connectionId ?? `incoming-${pinner.id}`,
        pinner,
        note: conn.note ?? "",
        createdAt: conn.createdAt ?? new Date().toISOString(),
      });
    }
    discoverPinners.push(pinner);
  }

  // Sort My Pinners: recently active first, then by pinCount desc
  myPinners.sort((a, b) => {
    if (a.isOnlineRecent !== b.isOnlineRecent) return a.isOnlineRecent ? -1 : 1;
    return b.pinCount - a.pinCount;
  });

  // Sort Discover Pinners: mutual country / shared interest first, then pinCount desc
  const reasonPriority = (k?: DirectoryPinner["recommendationReasonKey"]): number => {
    if (k === "recommendedMutual") return 0;
    if (k === "recommendedSharedInterest") return 1;
    return 2;
  };
  discoverPinners.sort((a, b) => {
    const diff =
      reasonPriority(a.recommendationReasonKey) -
      reasonPriority(b.recommendationReasonKey);
    if (diff !== 0) return diff;
    return b.pinCount - a.pinCount;
  });

  return {
    currentUserId,
    currentUserCountry,
    incomingRequests,
    myPinners,
    discoverPinners,
    connectionMap,
    availableCountries,
  };
}
