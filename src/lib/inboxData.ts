import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types";
import { ANONYMOUS } from "@/lib/constants";
import { formatCoordinates, type MapPin } from "@/lib/pin";
import { fetchPins } from "@/lib/pinQueries";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
import { computePassportStamps } from "@/lib/stamps";
import {
  FULL_PROFILE_COLUMNS,
  LEGACY_PROFILE_COLUMNS,
  isMissingProfileColumnError,
  normalizeProfilePassport,
  resolvePassportAvatar,
  type ProfilePassportData,
  type RawProfileRow,
} from "@/lib/profilePassport";
import {
  fetchPinnerConnections,
  findCountryFlagOption,
  getConnectionStatusMap,
} from "@/lib/pinnerConnections";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type InboxTab = "all" | "replies" | "saved-notes" | "stamps" | "live-chat";

export type InboxDispatchCategory =
  | "replies"
  | "saved-notes"
  | "stamps"
  | "live-chat";

export type InboxDispatchKind =
  | "join_me_reply"
  | "direct_mail"
  | "direct_reply"
  | "saved_note"
  | "stamp"
  | "live_chat";

export interface InboxThreadMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderInitials: string;
  isMine: boolean;
  body: string;
  createdAt: string;
  isUnread: boolean;
  dbMessageId?: string;
}

export interface InboxDispatchItem {
  id: string;
  category: InboxDispatchCategory;
  kind: InboxDispatchKind;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderInitials: string;
  subject: string;
  preview: string;
  body: string;
  createdAt: string;
  isUnread: boolean;
  stampLabel: string;
  photoUrl?: string;
  coords?: string;
  place?: string;
  postId?: string;
  pinId?: string;
  peerId?: string;
  dbMessageId?: string;
  threadKey?: string;
  peerName?: string;
  peerAvatar?: string;
  peerInitials?: string;
  latestSenderId?: string;
  threadMessages?: InboxThreadMessage[];
}

export interface InboxPeerSummary {
  displayName: string;
  avatarUrl: string;
  initials: string;
}

export interface SavedPinnerNote {
  saveId: string;
  pinId: string;
  savedAt: string;
  savedToMap: boolean;
  pin: MapPin;
  regionStamp: string;
}

export type DirectMessageChannel = "mail" | "reply" | "live_chat";

export interface DirectMessageRow {
  id: string;
  sender_id: string;
  recipient_id: string;
  subject: string;
  body: string;
  channel: DirectMessageChannel;
  pin_id: string | null;
  read_at: string | null;
  created_at: string;
}

export interface LiveChatMessage {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  createdAt: string;
  readAt?: string | null;
  isMine: boolean;
}

export interface LiveChatPeer {
  id: string;
  displayName: string;
  initials: string;
  avatarUrl: string;
  city: string;
  country: string;
  stampCode: string;
  isOnline: boolean;
  lastActivityAt: string | null;
  sharedPin?: {
    id: string;
    title: string;
    place: string;
    photoUrl: string;
    lat: number;
    lng: number;
  };
  messages: LiveChatMessage[];
  unreadCount: number;
}

export interface InboxPagePayload {
  currentUserId: string;
  dispatches: InboxDispatchItem[];
  savedNotes: SavedPinnerNote[];
  chatPeers: LiveChatPeer[];
  savedPinIds: string[];
  allPublicPins: MapPin[];
}

// ---------------------------------------------------------------------------
// Formatting & Tab Helpers
// ---------------------------------------------------------------------------

export function normalizeInboxTab(raw?: string | null): InboxTab {
  if (!raw) return "all";
  if (raw === "friends" || raw === "saved-notes") return "saved-notes";
  if (raw === "join-me" || raw === "replies") return "replies";
  if (raw === "stamps") return "stamps";
  if (raw === "live-chat") return "live-chat";
  return "all";
}

export function getSenderInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "PS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase() || "PS";
}

export function buildRegionStamp(
  city?: string | null,
  country?: string | null,
): string {
  const cleanCity = (city ?? "").trim().toUpperCase();
  const cleanCountry = (country ?? "").trim();
  const code = findCountryFlagOption(cleanCountry)?.code;
  if (cleanCity && code) {
    return `${cleanCity.slice(0, 12)} • ${code}`;
  }
  if (cleanCity) return cleanCity.slice(0, 14);
  if (code) return `FIELD • ${code}`;
  if (cleanCountry) return cleanCountry.slice(0, 12).toUpperCase();
  return "PINSNAP";
}

export function buildSavedNoteFromPin(
  pin: MapPin,
  savedAt = pin.created_at,
  savedToMap = false,
  saveId = `local-save-${pin.id}`,
): SavedPinnerNote {
  return {
    saveId,
    pinId: pin.id,
    savedAt,
    savedToMap,
    pin,
    regionStamp: buildRegionStamp(pin.city, pin.country),
  };
}

// ---------------------------------------------------------------------------
// Thread Grouping Helpers (Original Mail + Chronological Reply Tail)
// ---------------------------------------------------------------------------

export function normalizeThreadSubject(subject: string): string {
  return subject
    .trim()
    .replace(/^(?:(?:re|fwd|fw)\s*:\s*)+/i, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function getDispatchThreadKey(
  item: Pick<
    InboxDispatchItem,
    "id" | "kind" | "peerId" | "pinId" | "postId" | "subject"
  >,
): string {
  if (item.kind === "direct_mail" || item.kind === "direct_reply") {
    if (item.peerId) {
      if (item.pinId) {
        return `dm-thread:${item.peerId}:pin:${item.pinId}`;
      }
      return `dm-thread:${item.peerId}:subj:${normalizeThreadSubject(item.subject)}`;
    }
  }
  if (item.kind === "join_me_reply" && item.postId) {
    return `joinme-thread:${item.postId}`;
  }
  return item.id;
}

function dedupeThreadMessageKey(msg: InboxThreadMessage): string {
  if (msg.dbMessageId) return `db:${msg.dbMessageId}`;
  return `id:${msg.id.replace(/^dm-/, "")}`;
}

export function groupDispatchesIntoThreads(
  items: readonly InboxDispatchItem[],
  currentUserId: string,
  peerLookup?: ReadonlyMap<string, InboxPeerSummary>,
): InboxDispatchItem[] {
  const groups = new Map<string, InboxDispatchItem[]>();

  for (const item of items) {
    const key = item.threadKey || getDispatchThreadKey(item);
    const list = groups.get(key);
    if (list) {
      list.push(item);
    } else {
      groups.set(key, [item]);
    }
  }

  const result: InboxDispatchItem[] = [];

  for (const [threadKey, groupItems] of groups.entries()) {
    const isDmThread = groupItems.some(
      (i) => i.kind === "direct_mail" || i.kind === "direct_reply",
    );
    const isJoinMeThread = groupItems.some((i) => i.kind === "join_me_reply");

    // Non-threaded dispatches (saved_note, stamp, live_chat) pass through cleanly
    if (!isDmThread && !isJoinMeThread) {
      const single = groupItems[0];
      result.push({
        ...single,
        threadKey,
        latestSenderId: single.latestSenderId ?? single.senderId,
      });
      continue;
    }

    // Flatten any pre-grouped threadMessages and deduplicate idempotently
    const messageByKey = new Map<string, InboxThreadMessage>();
    for (const item of groupItems) {
      const extracted: InboxThreadMessage[] =
        item.threadMessages && item.threadMessages.length > 0
          ? item.threadMessages
          : [
              {
                id: item.dbMessageId || item.id,
                senderId: item.senderId,
                senderName: item.senderName,
                senderAvatar: item.senderAvatar,
                senderInitials: item.senderInitials,
                isMine: item.senderId === currentUserId,
                body: item.body,
                createdAt: item.createdAt,
                isUnread: item.isUnread,
                dbMessageId: item.dbMessageId,
              },
            ];

      for (const msg of extracted) {
        const msgKey = dedupeThreadMessageKey(msg);
        const existing = messageByKey.get(msgKey);
        if (!existing) {
          messageByKey.set(msgKey, {
            ...msg,
            isMine: msg.senderId === currentUserId,
          });
        } else {
          // Prefer read state if either copy has been marked read, and fill missing avatar/id
          messageByKey.set(msgKey, {
            ...existing,
            senderAvatar: existing.senderAvatar || msg.senderAvatar,
            dbMessageId: existing.dbMessageId || msg.dbMessageId,
            isUnread: existing.isUnread && msg.isUnread,
          });
        }
      }
    }

    // Chronological order: oldest (original mail) first -> newest reply at the tail
    const threadMessages = Array.from(messageByKey.values()).sort((a, b) => {
      const cmp = a.createdAt.localeCompare(b.createdAt);
      if (cmp !== 0) return cmp;
      return a.id.localeCompare(b.id);
    });

    const firstMsg = threadMessages[0];
    const lastMsg = threadMessages[threadMessages.length - 1];

    // Sort source items oldest-first so we pick original subject & richest metadata
    const chronologicalItems = [...groupItems].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt),
    );
    const firstItem = chronologicalItems[0];

    const peerId = groupItems.find((i) => i.peerId)?.peerId;
    const pinId = groupItems.find((i) => i.pinId)?.pinId;
    const postId = groupItems.find((i) => i.postId)?.postId;
    const photoUrl = groupItems.find((i) => i.photoUrl)?.photoUrl;
    const coords = groupItems.find((i) => i.coords)?.coords;
    const place = groupItems.find((i) => i.place)?.place;
    const stampLabel =
      groupItems.find((i) => i.stampLabel)?.stampLabel ?? firstItem.stampLabel;
    const subject =
      chronologicalItems.find((i) => i.subject.trim().length > 0)?.subject ??
      firstItem.subject;

    // Resolve counterpart display metadata so replying NEVER overwrites the envelope sender with yourself
    const peerFromLookup = peerId ? peerLookup?.get(peerId) : undefined;
    const itemWithPeer = groupItems.find((i) => i.peerName);
    const counterpartMsg = threadMessages.find((m) => !m.isMine);

    let resolvedPeerName =
      peerFromLookup?.displayName ||
      itemWithPeer?.peerName ||
      counterpartMsg?.senderName ||
      firstMsg.senderName;
    let resolvedPeerAvatar =
      peerFromLookup?.avatarUrl ||
      itemWithPeer?.peerAvatar ||
      counterpartMsg?.senderAvatar ||
      firstMsg.senderAvatar;
    let resolvedPeerInitials =
      peerFromLookup?.initials ||
      itemWithPeer?.peerInitials ||
      counterpartMsg?.senderInitials ||
      getSenderInitials(resolvedPeerName);

    if (!isDmThread && counterpartMsg) {
      resolvedPeerName = counterpartMsg.senderName;
      resolvedPeerAvatar = counterpartMsg.senderAvatar;
      resolvedPeerInitials = counterpartMsg.senderInitials;
    }

    const kind: InboxDispatchKind = isDmThread
      ? groupItems.some((i) => i.kind === "direct_mail")
        ? "direct_mail"
        : "direct_reply"
      : "join_me_reply";

    result.push({
      id: threadKey,
      threadKey,
      category: "replies",
      kind,
      senderId: isDmThread ? (peerId ?? firstMsg.senderId) : firstMsg.senderId,
      senderName: resolvedPeerName,
      senderAvatar: resolvedPeerAvatar,
      senderInitials: resolvedPeerInitials,
      peerName: resolvedPeerName,
      peerAvatar: resolvedPeerAvatar,
      peerInitials: resolvedPeerInitials,
      subject,
      preview: lastMsg.body.slice(0, 110),
      body: firstMsg.body,
      createdAt: lastMsg.createdAt,
      latestSenderId: lastMsg.senderId,
      isUnread: threadMessages.some((m) => !m.isMine && m.isUnread),
      stampLabel,
      photoUrl,
      coords,
      place,
      postId,
      pinId,
      peerId,
      dbMessageId: lastMsg.dbMessageId,
      threadMessages,
    });
  }

  result.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return result;
}

// ---------------------------------------------------------------------------
// Missing-Table Guard
// ---------------------------------------------------------------------------

export function isMissingInboxTableError(
  err: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!err) return false;
  const code = err.code ?? "";
  const msg = err.message ?? "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /relation .* does not exist/i.test(msg) ||
    /Could not find the table/i.test(msg)
  );
}

// ---------------------------------------------------------------------------
// Saved Pins — Resilient Supabase + localStorage Fallback & useSyncExternalStore
// ---------------------------------------------------------------------------

const LOCAL_SAVED_PINS_PREFIX = "pinsnap_saved_pins_v1_";
const LOCAL_SAVED_MAP_PREFIX = "pinsnap_saved_pins_map_v1_";

export const EMPTY_SAVED_PIN_IDS: readonly string[] = [];
export const EMPTY_SAVED_MAP_FLAGS: Readonly<Record<string, boolean>> = {};

const savedIdsCache = new Map<
  string,
  { raw: string | null; ids: readonly string[] }
>();
const savedMapCache = new Map<
  string,
  { raw: string | null; flags: Readonly<Record<string, boolean>> }
>();
const savedPinListeners = new Set<() => void>();

function savedPinsKey(userId: string): string {
  return `${LOCAL_SAVED_PINS_PREFIX}${userId}`;
}

function savedMapKey(userId: string): string {
  return `${LOCAL_SAVED_MAP_PREFIX}${userId}`;
}

function notifySavedPinListeners(): void {
  for (const listener of savedPinListeners) {
    listener();
  }
}

export function readLocalSavedPinIds(
  userId: string | null | undefined,
): readonly string[] {
  if (typeof window === "undefined" || !userId) {
    return EMPTY_SAVED_PIN_IDS;
  }
  const key = savedPinsKey(userId);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = savedIdsCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.ids;
    }
    if (!raw) {
      savedIdsCache.set(key, { raw: null, ids: EMPTY_SAVED_PIN_IDS });
      return EMPTY_SAVED_PIN_IDS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      savedIdsCache.set(key, { raw, ids: EMPTY_SAVED_PIN_IDS });
      return EMPTY_SAVED_PIN_IDS;
    }
    const ids = Array.from(
      new Set(parsed.filter((x): x is string => typeof x === "string" && x.length > 0)),
    );
    savedIdsCache.set(key, { raw, ids });
    return ids;
  } catch {
    return EMPTY_SAVED_PIN_IDS;
  }
}

function writeLocalSavedPinIds(userId: string, ids: readonly string[]): void {
  if (typeof window === "undefined" || !userId) return;
  const key = savedPinsKey(userId);
  const unique = Array.from(new Set(ids.filter(Boolean)));
  try {
    const raw = JSON.stringify(unique);
    window.localStorage.setItem(key, raw);
    savedIdsCache.set(key, { raw, ids: unique });
    notifySavedPinListeners();
  } catch {
    // Ignore quota / private-mode errors
  }
}

export function readLocalSavedMapFlags(
  userId: string | null | undefined,
): Readonly<Record<string, boolean>> {
  if (typeof window === "undefined" || !userId) {
    return EMPTY_SAVED_MAP_FLAGS;
  }
  const key = savedMapKey(userId);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = savedMapCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.flags;
    }
    if (!raw) {
      savedMapCache.set(key, { raw: null, flags: EMPTY_SAVED_MAP_FLAGS });
      return EMPTY_SAVED_MAP_FLAGS;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      savedMapCache.set(key, { raw, flags: EMPTY_SAVED_MAP_FLAGS });
      return EMPTY_SAVED_MAP_FLAGS;
    }
    const flags: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "boolean") flags[k] = v;
    }
    savedMapCache.set(key, { raw, flags });
    return flags;
  } catch {
    return EMPTY_SAVED_MAP_FLAGS;
  }
}

function writeLocalSavedMapFlags(
  userId: string,
  flags: Readonly<Record<string, boolean>>,
): void {
  if (typeof window === "undefined" || !userId) return;
  const key = savedMapKey(userId);
  try {
    const copy = { ...flags };
    const raw = JSON.stringify(copy);
    window.localStorage.setItem(key, raw);
    savedMapCache.set(key, { raw, flags: copy });
    notifySavedPinListeners();
  } catch {
    // Ignore quota / private-mode errors
  }
}

export function subscribeLocalSavedPins(listener: () => void): () => void {
  savedPinListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      savedPinListeners.delete(listener);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (
      !event.key ||
      event.key.startsWith(LOCAL_SAVED_PINS_PREFIX) ||
      event.key.startsWith(LOCAL_SAVED_MAP_PREFIX)
    ) {
      savedIdsCache.clear();
      savedMapCache.clear();
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    savedPinListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

export async function fetchSavedPinIds(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<{ pinIds: string[]; usedFallback: boolean }> {
  if (!userId) return { pinIds: [], usedFallback: false };
  const res = await supabase
    .from("saved_pins")
    .select("pin_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (res.error) {
    if (isMissingInboxTableError(res.error)) {
      return { pinIds: [], usedFallback: true };
    }
    return { pinIds: [], usedFallback: false };
  }

  return {
    pinIds: (res.data ?? []).map((r) => r.pin_id),
    usedFallback: false,
  };
}

export async function toggleSavedPinRecord(
  supabase: SupabaseClient<Database>,
  userId: string,
  pinId: string,
): Promise<{ saved: boolean; usedFallback?: boolean; error?: string }> {
  if (!userId || !pinId) {
    return { saved: false, error: "Invalid user or pin." };
  }

  const existingRes = await supabase
    .from("saved_pins")
    .select("id")
    .eq("user_id", userId)
    .eq("pin_id", pinId)
    .maybeSingle();

  if (existingRes.error && isMissingInboxTableError(existingRes.error)) {
    const current = readLocalSavedPinIds(userId);
    const alreadySaved = current.includes(pinId);
    const nextIds = alreadySaved
      ? current.filter((id) => id !== pinId)
      : [pinId, ...current];
    writeLocalSavedPinIds(userId, nextIds);
    return { saved: !alreadySaved, usedFallback: true };
  }

  if (existingRes.error) {
    return { saved: false, error: existingRes.error.message };
  }

  if (existingRes.data) {
    const delRes = await supabase
      .from("saved_pins")
      .delete()
      .eq("id", existingRes.data.id);
    if (delRes.error) {
      return { saved: true, error: delRes.error.message };
    }
    // Keep local cache consistent if it had stale entries
    const local = readLocalSavedPinIds(userId);
    if (local.includes(pinId)) {
      writeLocalSavedPinIds(
        userId,
        local.filter((id) => id !== pinId),
      );
    }
    return { saved: false, usedFallback: false };
  }

  const insRes = await supabase.from("saved_pins").insert({
    user_id: userId,
    pin_id: pinId,
    saved_to_map: false,
  });

  if (insRes.error) {
    if (isMissingInboxTableError(insRes.error)) {
      const current = readLocalSavedPinIds(userId);
      const nextIds = current.includes(pinId) ? current : [pinId, ...current];
      writeLocalSavedPinIds(userId, nextIds);
      return { saved: true, usedFallback: true };
    }
    return { saved: false, error: insRes.error.message };
  }

  return { saved: true, usedFallback: false };
}

export async function toggleSavedNoteOnMap(
  supabase: SupabaseClient<Database>,
  userId: string,
  pinId: string,
  savedToMap: boolean,
): Promise<{ ok: boolean; savedToMap: boolean; usedFallback?: boolean; error?: string }> {
  if (!userId || !pinId) {
    return { ok: false, savedToMap, error: "Invalid user or pin." };
  }

  const res = await supabase
    .from("saved_pins")
    .update({ saved_to_map: savedToMap })
    .eq("user_id", userId)
    .eq("pin_id", pinId);

  if (!res.error) {
    const localFlags = readLocalSavedMapFlags(userId);
    if (pinId in localFlags) {
      writeLocalSavedMapFlags(userId, { ...localFlags, [pinId]: savedToMap });
    }
    return { ok: true, savedToMap, usedFallback: false };
  }

  if (isMissingInboxTableError(res.error)) {
    const localFlags = readLocalSavedMapFlags(userId);
    writeLocalSavedMapFlags(userId, { ...localFlags, [pinId]: savedToMap });
    return { ok: true, savedToMap, usedFallback: true };
  }

  return { ok: false, savedToMap, error: res.error.message };
}

// ---------------------------------------------------------------------------
// Direct Messages — Resilient Supabase + localStorage Fallback & useSyncExternalStore
// ---------------------------------------------------------------------------

const LOCAL_DMS_PREFIX = "pinsnap_direct_messages_v1_";
export const EMPTY_LOCAL_DMS: readonly DirectMessageRow[] = [];

const localDmsCache = new Map<
  string,
  { raw: string | null; rows: readonly DirectMessageRow[] }
>();
const localDmListeners = new Set<() => void>();

function localDmsKey(userId: string): string {
  return `${LOCAL_DMS_PREFIX}${userId}`;
}

function notifyLocalDmListeners(): void {
  for (const listener of localDmListeners) {
    listener();
  }
}

export function readLocalDirectMessages(
  userId: string | null | undefined,
): readonly DirectMessageRow[] {
  if (typeof window === "undefined" || !userId) {
    return EMPTY_LOCAL_DMS;
  }
  const key = localDmsKey(userId);
  try {
    const raw = window.localStorage.getItem(key);
    const cached = localDmsCache.get(key);
    if (cached && cached.raw === raw) {
      return cached.rows;
    }
    if (!raw) {
      localDmsCache.set(key, { raw: null, rows: EMPTY_LOCAL_DMS });
      return EMPTY_LOCAL_DMS;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localDmsCache.set(key, { raw, rows: EMPTY_LOCAL_DMS });
      return EMPTY_LOCAL_DMS;
    }
    const rows = parsed.filter(
      (r): r is DirectMessageRow =>
        Boolean(r) &&
        typeof r.id === "string" &&
        typeof r.sender_id === "string" &&
        typeof r.recipient_id === "string" &&
        typeof r.body === "string" &&
        (r.channel === "mail" || r.channel === "reply" || r.channel === "live_chat"),
    );
    localDmsCache.set(key, { raw, rows });
    return rows;
  } catch {
    return EMPTY_LOCAL_DMS;
  }
}

function writeLocalDirectMessages(
  userId: string,
  rows: readonly DirectMessageRow[],
): void {
  if (typeof window === "undefined" || !userId) return;
  const key = localDmsKey(userId);
  try {
    const trimmed = rows.slice(0, 150);
    const raw = JSON.stringify(trimmed);
    window.localStorage.setItem(key, raw);
    localDmsCache.set(key, { raw, rows: trimmed });
    notifyLocalDmListeners();
  } catch {
    // Ignore quota / private-mode errors
  }
}

export function subscribeLocalDirectMessages(listener: () => void): () => void {
  localDmListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      localDmListeners.delete(listener);
    };
  }
  const handleStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(LOCAL_DMS_PREFIX)) {
      localDmsCache.clear();
      listener();
    }
  };
  window.addEventListener("storage", handleStorage);
  return () => {
    localDmListeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

const DIRECT_MESSAGE_COLUMNS =
  "id, sender_id, recipient_id, subject, body, channel, pin_id, read_at, created_at";

export async function sendDirectMessage(
  supabase: SupabaseClient<Database>,
  params: {
    senderId: string;
    recipientId: string;
    body: string;
    subject?: string;
    channel: DirectMessageChannel;
    pinId?: string | null;
  },
): Promise<{
  ok: boolean;
  message?: DirectMessageRow;
  usedFallback?: boolean;
  error?: string;
}> {
  const { senderId, recipientId, body, subject = "", channel, pinId = null } = params;
  const cleanBody = body.trim();
  const cleanSubject = subject.trim().slice(0, 160);

  if (!senderId || !recipientId || senderId === recipientId || !cleanBody) {
    return { ok: false, error: "Invalid direct message parameters." };
  }

  const res = await supabase
    .from("direct_messages")
    .insert({
      sender_id: senderId,
      recipient_id: recipientId,
      subject: cleanSubject,
      body: cleanBody,
      channel,
      pin_id: pinId,
    })
    .select(DIRECT_MESSAGE_COLUMNS)
    .single();

  if (!res.error && res.data) {
    return {
      ok: true,
      message: res.data as unknown as DirectMessageRow,
      usedFallback: false,
    };
  }

  if (isMissingInboxTableError(res.error)) {
    const now = new Date().toISOString();
    const fallbackRow: DirectMessageRow = {
      id: `local-dm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sender_id: senderId,
      recipient_id: recipientId,
      subject: cleanSubject,
      body: cleanBody,
      channel,
      pin_id: pinId,
      read_at: null,
      created_at: now,
    };
    const existing = readLocalDirectMessages(senderId);
    writeLocalDirectMessages(senderId, [fallbackRow, ...existing]);
    return {
      ok: true,
      message: fallbackRow,
      usedFallback: true,
    };
  }

  return {
    ok: false,
    error: res.error?.message ?? "Could not send message.",
  };
}

export const INBOX_UNREAD_EVENT = "pinsnap:inbox-unread-changed";

export function notifyInboxUnreadChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(INBOX_UNREAD_EVENT));
}

export async function fetchUnreadDirectMessageCount(
  supabase: SupabaseClient<Database>,
  currentUserId: string,
): Promise<number> {
  if (!currentUserId) return 0;

  const res = await supabase
    .from("direct_messages")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", currentUserId)
    .is("read_at", null);

  if (!res.error) {
    return typeof res.count === "number" ? res.count : 0;
  }

  if (isMissingInboxTableError(res.error)) {
    return readLocalDirectMessages(currentUserId).filter(
      (m) => m.recipient_id === currentUserId && !m.read_at,
    ).length;
  }

  return 0;
}

export async function markDirectMessagesRead(
  supabase: SupabaseClient<Database>,
  currentUserId: string,
  peerId?: string,
): Promise<{ ok: boolean; usedFallback?: boolean; error?: string }> {
  if (!currentUserId) return { ok: false, error: "Not signed in." };

  const now = new Date().toISOString();
  let query = supabase
    .from("direct_messages")
    .update({ read_at: now })
    .eq("recipient_id", currentUserId)
    .is("read_at", null);

  if (peerId) {
    query = query.eq("sender_id", peerId);
  }

  const res = await query;

  if (!res.error) {
    notifyInboxUnreadChanged();
    return { ok: true, usedFallback: false };
  }

  if (isMissingInboxTableError(res.error)) {
    const existing = readLocalDirectMessages(currentUserId);
    if (existing.length > 0) {
      const updated = existing.map((m) => {
        if (
          m.recipient_id === currentUserId &&
          !m.read_at &&
          (!peerId || m.sender_id === peerId)
        ) {
          return { ...m, read_at: now };
        }
        return m;
      });
      writeLocalDirectMessages(currentUserId, updated);
    }
    notifyInboxUnreadChanged();
    return { ok: true, usedFallback: true };
  }

  return { ok: false, error: res.error.message };
}

// ---------------------------------------------------------------------------
// Server Aggregator: fetchInboxPayload
// ---------------------------------------------------------------------------

interface RawJoinMeReplyRow {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  intent: string;
  created_at: string;
  profiles?: { display_name: string; avatar_url: string } | null;
}

interface RawSavedPinRow {
  id: string;
  pin_id: string;
  saved_to_map: boolean;
  created_at: string;
}

const ONLINE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

export async function fetchInboxPayload(
  supabase: SupabaseClient<Database>,
  currentUserId: string,
  fallbackName: string,
  locale = "en",
): Promise<InboxPagePayload> {
  const fetchProfiles = async (): Promise<ProfilePassportData[]> => {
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

  const fetchJoinMeRepliesRecent = async (): Promise<RawJoinMeReplyRow[]> => {
    let res = await supabase
      .from("join_me_replies")
      .select(
        "id, post_id, user_id, body, intent, created_at, profiles!inner ( display_name, avatar_url )",
      )
      .order("created_at", { ascending: false })
      .limit(30);

    if (res.error && res.error.code === "PGRST201") {
      res = await supabase
        .from("join_me_replies")
        .select(
          "id, post_id, user_id, body, intent, created_at, profiles!join_me_replies_user_id_fkey ( display_name, avatar_url )",
        )
        .order("created_at", { ascending: false })
        .limit(30);
    }

    if (res.error || !res.data) return [];
    return res.data as unknown as RawJoinMeReplyRow[];
  };

  const fetchSavedPinRows = async (): Promise<RawSavedPinRow[]> => {
    const res = await supabase
      .from("saved_pins")
      .select("id, pin_id, saved_to_map, created_at")
      .eq("user_id", currentUserId)
      .order("created_at", { ascending: false });

    if (res.error || !res.data) return [];
    return res.data as unknown as RawSavedPinRow[];
  };

  const fetchDirectMessageRows = async (): Promise<DirectMessageRow[]> => {
    const res = await supabase
      .from("direct_messages")
      .select(DIRECT_MESSAGE_COLUMNS)
      .or(`sender_id.eq.${currentUserId},recipient_id.eq.${currentUserId}`)
      .order("created_at", { ascending: false })
      .limit(120);

    if (res.error || !res.data) return [];
    return res.data as unknown as DirectMessageRow[];
  };

  const [
    { pins: allPublicPins },
    { posts: allJoinMe },
    joinMeReplies,
    profiles,
    savedPinRows,
    directMessages,
    connectionsRes,
  ] = await Promise.all([
    fetchPins(supabase, { isSignedIn: true, fallbackName }),
    fetchJoinMePosts(supabase, fallbackName),
    fetchJoinMeRepliesRecent(),
    fetchProfiles(),
    fetchSavedPinRows(),
    fetchDirectMessageRows(),
    fetchPinnerConnections(supabase, currentUserId),
  ]);

  const profileById = new Map<string, ProfilePassportData>(
    profiles.map((p) => [p.id, p]),
  );
  const pinById = new Map<string, MapPin>(allPublicPins.map((p) => [p.id, p]));
  const latestPinByUser = new Map<string, MapPin>();
  for (const pin of allPublicPins) {
    if (!latestPinByUser.has(pin.owner_id)) {
      latestPinByUser.set(pin.owner_id, pin);
    }
  }

  const userPins = allPublicPins.filter((p) => p.owner_id === currentUserId);
  const userJoinMe = allJoinMe.filter((p) => p.owner_id === currentUserId);
  const postById = new Map(allJoinMe.map((p) => [p.id, p]));
  const connectionMap = getConnectionStatusMap(
    connectionsRes.rows,
    currentUserId,
  );

  // 1. Saved Pinner Notes
  const savedPinIds = savedPinRows.map((r) => r.pin_id);
  const savedNotes: SavedPinnerNote[] = [];
  for (const row of savedPinRows) {
    const pin = pinById.get(row.pin_id);
    if (!pin) continue;
    savedNotes.push({
      saveId: row.id,
      pinId: row.pin_id,
      savedAt: row.created_at,
      savedToMap: Boolean(row.saved_to_map),
      pin,
      regionStamp: buildRegionStamp(pin.city, pin.country),
    });
  }

  // 2. Group Live Chat messages by peer
  const liveMessagesByPeer = new Map<string, LiveChatMessage[]>();
  const unreadLiveByPeer = new Map<string, number>();
  const latestDmByPeer = new Map<string, DirectMessageRow>();

  for (const dm of directMessages) {
    const peerId = dm.sender_id === currentUserId ? dm.recipient_id : dm.sender_id;
    if (!latestDmByPeer.has(peerId)) {
      latestDmByPeer.set(peerId, dm);
    }
    if (dm.channel === "live_chat") {
      const list = liveMessagesByPeer.get(peerId) ?? [];
      list.push({
        id: dm.id,
        senderId: dm.sender_id,
        recipientId: dm.recipient_id,
        body: dm.body,
        createdAt: dm.created_at,
        readAt: dm.read_at,
        isMine: dm.sender_id === currentUserId,
      });
      liveMessagesByPeer.set(peerId, list);
      if (dm.recipient_id === currentUserId && !dm.read_at) {
        unreadLiveByPeer.set(peerId, (unreadLiveByPeer.get(peerId) ?? 0) + 1);
      }
    }
  }

  // Sort each peer's live chat messages chronologically (oldest first)
  for (const list of liveMessagesByPeer.values()) {
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  // 3. Build chatPeers (My Pinners + DM partners + active non-anonymous travelers)
  const nowMs = Date.now();
  const chatPeers: LiveChatPeer[] = [];

  for (const profile of profiles) {
    if (profile.id === currentUserId) continue;
    if (!profile.display_name || profile.display_name === ANONYMOUS) continue;

    const latestPin = latestPinByUser.get(profile.id);
    const messages = liveMessagesByPeer.get(profile.id) ?? [];
    const lastMsgAt = messages.length > 0 ? messages[messages.length - 1].createdAt : null;
    const latestDmAt = latestDmByPeer.get(profile.id)?.created_at ?? null;
    const candidates = [lastMsgAt, latestDmAt, latestPin?.created_at ?? null].filter(
      (d): d is string => Boolean(d),
    );
    candidates.sort((a, b) => b.localeCompare(a));
    const lastActivityAt = candidates[0] ?? profile.created_at ?? null;

    const lastMs = lastActivityAt ? Date.parse(lastActivityAt) : NaN;
    const isOnline = Number.isFinite(lastMs) && nowMs - lastMs <= ONLINE_WINDOW_MS;

    const city = latestPin?.city?.trim() || "";
    const country = latestPin?.country?.trim() || "";
    const stampCode =
      (city ? city.slice(0, 3).toUpperCase() : "") ||
      findCountryFlagOption(country || profile.nationality)?.code ||
      "PIN";

    const sharedPin = latestPin
      ? {
          id: latestPin.id,
          title:
            latestPin.title ||
            [latestPin.city, latestPin.country].filter(Boolean).join(", ") ||
            fallbackName,
          place: [latestPin.city, latestPin.country].filter(Boolean).join(", "),
          photoUrl: latestPin.photo_url,
          lat: latestPin.lat,
          lng: latestPin.lng,
        }
      : undefined;

    chatPeers.push({
      id: profile.id,
      displayName: profile.display_name,
      initials: getSenderInitials(profile.display_name),
      avatarUrl: resolvePassportAvatar(profile.avatar_url, profile.gender),
      city,
      country,
      stampCode,
      isOnline,
      lastActivityAt,
      sharedPin,
      messages,
      unreadCount: unreadLiveByPeer.get(profile.id) ?? 0,
    });
  }

  chatPeers.sort((a, b) => {
    const aHasMsg = a.messages.length > 0 ? 1 : 0;
    const bHasMsg = b.messages.length > 0 ? 1 : 0;
    if (aHasMsg !== bHasMsg) return bHasMsg - aHasMsg;

    const aConnected = connectionMap[a.id]?.status === "connected" ? 1 : 0;
    const bConnected = connectionMap[b.id]?.status === "connected" ? 1 : 0;
    if (aConnected !== bConnected) return bConnected - aConnected;

    if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;

    return (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? "");
  });

  // 4. Build unified Dispatches list
  const dispatches: InboxDispatchItem[] = [];

  // 4a. Direct mail & direct replies
  for (const dm of directMessages) {
    if (dm.channel !== "mail" && dm.channel !== "reply") continue;
    const peerId = dm.sender_id === currentUserId ? dm.recipient_id : dm.sender_id;
    const senderProfile = profileById.get(dm.sender_id);
    const peerProfile = profileById.get(peerId);
    const senderName = senderProfile?.display_name || fallbackName;
    const senderAvatar = senderProfile
      ? resolvePassportAvatar(senderProfile.avatar_url, senderProfile.gender)
      : "";
    const peerName = peerProfile?.display_name || fallbackName;
    const peerAvatar = peerProfile
      ? resolvePassportAvatar(peerProfile.avatar_url, peerProfile.gender)
      : "";
    const attachedPin = dm.pin_id ? pinById.get(dm.pin_id) : undefined;
    const place = attachedPin
      ? [attachedPin.city, attachedPin.country].filter(Boolean).join(", ")
      : undefined;
    const peerLatestPin = latestPinByUser.get(peerId);
    const stampLabel = attachedPin
      ? `PAR AVION • ${buildRegionStamp(attachedPin.city, attachedPin.country)}`
      : `PAR AVION • ${buildRegionStamp(peerLatestPin?.city, peerLatestPin?.country || peerProfile?.nationality)}`;

    dispatches.push({
      id: `dm-${dm.id}`,
      category: "replies",
      kind: dm.channel === "mail" ? "direct_mail" : "direct_reply",
      senderId: dm.sender_id,
      senderName,
      senderAvatar,
      senderInitials: getSenderInitials(senderName),
      peerName,
      peerAvatar,
      peerInitials: getSenderInitials(peerName),
      subject:
        dm.subject ||
        (attachedPin?.title
          ? `Re: ${attachedPin.title}`
          : locale === "th"
            ? `จดหมายจาก ${peerName}`
            : `Dispatch with ${peerName}`),
      preview: dm.body.slice(0, 110),
      body: dm.body,
      createdAt: dm.created_at,
      isUnread: dm.recipient_id === currentUserId && !dm.read_at,
      stampLabel,
      photoUrl: attachedPin?.photo_url,
      coords: attachedPin
        ? formatCoordinates(attachedPin.lat, attachedPin.lng)
        : undefined,
      place,
      pinId: attachedPin?.id,
      peerId,
      dbMessageId: dm.id,
    });
  }

  // 4b. Join Me replies
  for (const r of joinMeReplies) {
    const post = postById.get(r.post_id);
    if (!post) continue;
    const senderName = r.profiles?.display_name || fallbackName;
    const senderAvatar = r.profiles?.avatar_url || "";
    const peerId = r.user_id !== currentUserId ? r.user_id : post.owner_id !== currentUserId ? post.owner_id : undefined;

    dispatches.push({
      id: `joinme-reply-${r.id}`,
      category: "replies",
      kind: "join_me_reply",
      senderId: r.user_id,
      senderName,
      senderAvatar,
      senderInitials: getSenderInitials(senderName),
      subject: post.title,
      preview: r.body.slice(0, 110),
      body: r.body,
      createdAt: r.created_at,
      isUnread: r.user_id !== currentUserId,
      stampLabel: `PAR AVION • ${buildRegionStamp(post.city, post.country)}`,
      coords: formatCoordinates(post.lat, post.lng),
      place: [post.city, post.country].filter(Boolean).join(", "),
      postId: post.id,
      peerId,
    });
  }

  // 4c. Saved Pinner Notes dispatches
  for (const note of savedNotes.slice(0, 10)) {
    const { pin } = note;
    const place = [pin.city, pin.country].filter(Boolean).join(", ");
    const subject =
      pin.title ||
      place ||
      (locale === "th" ? "โน้ตจากพินเนอร์" : "Saved Pinner Note");

    dispatches.push({
      id: `saved-${note.saveId}`,
      category: "saved-notes",
      kind: "saved_note",
      senderId: pin.owner_id,
      senderName: pin.owner_display_name,
      senderAvatar: pin.owner_avatar_url,
      senderInitials: getSenderInitials(pin.owner_display_name),
      subject,
      preview: (pin.notes || place || subject).slice(0, 110),
      body: pin.notes || place || subject,
      createdAt: note.savedAt,
      isUnread: false,
      stampLabel: note.regionStamp,
      photoUrl: pin.photo_url,
      coords: formatCoordinates(pin.lat, pin.lng),
      place,
      pinId: pin.id,
      peerId: pin.owner_id !== currentUserId ? pin.owner_id : undefined,
    });
  }

  // 4d. Unlocked Passport Stamps dispatches
  const stamps = computePassportStamps(userPins, userJoinMe);
  const latestUserPinDate = userPins[0]?.created_at ?? new Date().toISOString();
  for (const stamp of stamps.filter((s) => s.unlocked).slice(0, 4)) {
    const stampTitle = locale === "th" ? stamp.titleTh : stamp.titleEn;
    const stampDesc = locale === "th" ? stamp.descriptionTh : stamp.descriptionEn;
    dispatches.push({
      id: `stamp-${stamp.id}`,
      category: "stamps",
      kind: "stamp",
      senderId: "pinsnap-postbox",
      senderName: "PinSnap Postbox",
      senderAvatar: "",
      senderInitials: "PS",
      subject: `${stamp.icon} ${stampTitle}`,
      preview: stampDesc,
      body: stampDesc,
      createdAt: latestUserPinDate,
      isUnread: false,
      stampLabel: `STAMP • ${stamp.code}`,
    });
  }

  // 4e. Latest Live Chat threads
  for (const peer of chatPeers) {
    if (peer.messages.length === 0) continue;
    const lastMsg = peer.messages[peer.messages.length - 1];
    const place = [peer.city, peer.country].filter(Boolean).join(", ");
    dispatches.push({
      id: `live-${peer.id}`,
      category: "live-chat",
      kind: "live_chat",
      senderId: lastMsg.senderId,
      senderName: peer.displayName,
      senderAvatar: peer.avatarUrl,
      senderInitials: peer.initials,
      subject:
        locale === "th"
          ? `แชตสดกับ ${peer.displayName}`
          : `Live Chat • ${peer.displayName}`,
      preview: lastMsg.body.slice(0, 110),
      body: lastMsg.body,
      createdAt: lastMsg.createdAt,
      isUnread: peer.unreadCount > 0,
      stampLabel: `LIVE • ${peer.stampCode}`,
      photoUrl: peer.sharedPin?.photoUrl,
      coords: peer.sharedPin
        ? formatCoordinates(peer.sharedPin.lat, peer.sharedPin.lng)
        : undefined,
      place: place || peer.sharedPin?.place,
      peerId: peer.id,
      dbMessageId: lastMsg.id,
    });
  }

  const peerLookup = new Map<string, InboxPeerSummary>();
  for (const profile of profiles) {
    const displayName = profile.display_name || fallbackName;
    peerLookup.set(profile.id, {
      displayName,
      avatarUrl: resolvePassportAvatar(profile.avatar_url, profile.gender),
      initials: getSenderInitials(displayName),
    });
  }

  const threadedDispatches = groupDispatchesIntoThreads(
    dispatches,
    currentUserId,
    peerLookup,
  );

  return {
    currentUserId,
    dispatches: threadedDispatches,
    savedNotes,
    chatPeers,
    savedPinIds,
    allPublicPins,
  };
}
