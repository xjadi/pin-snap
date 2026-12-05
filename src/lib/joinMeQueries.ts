import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types";
import type {
  JoinMePost,
  JoinMePostType,
  JoinMeReply,
  JoinMeReplyIntent,
  JoinMeReplyKind,
} from "@/lib/joinMe";

type RawJoinMeReplySummary = {
  id: string;
  user_id: string;
  intent: "join" | "reply";
  spots_requested?: number | null;
};

type RawJoinMeRow = {
  id: string;
  user_id: string;
  post_type?: string | null;
  category?: string | null;
  title: string;
  city: string;
  country: string;
  meeting_point?: string | null;
  destination?: string | null;
  lat: number;
  lng: number;
  start_date: string;
  end_date: string | null;
  schedule_note: string;
  details: string;
  total_cost?: number | string | null;
  currency?: string | null;
  max_spots?: number | null;
  cost_tags?: string[] | null;
  vibe?: string | null;
  bill_style?: string | null;
  welcome_tags?: string[] | null;
  is_live_now?: boolean | null;
  instant_join?: boolean | null;
  live_chat_enabled?: boolean | null;
  status: "open" | "closed";
  created_at: string;
  profiles?: { display_name: string; avatar_url: string } | null;
  join_me_replies?: RawJoinMeReplySummary[] | null;
};

type RawReplyRow = {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  intent: "join" | "reply";
  spots_requested?: number | null;
  photo_url?: string | null;
  reply_kind?: string | null;
  created_at: string;
  profiles?: { display_name: string; avatar_url: string } | null;
};

const FULL_POST_COLUMNS =
  "id, user_id, post_type, category, title, city, country, meeting_point, destination, lat, lng, start_date, end_date, schedule_note, details, total_cost, currency, max_spots, cost_tags, vibe, bill_style, welcome_tags, is_live_now, instant_join, live_chat_enabled, status, created_at";

const LEGACY_POST_COLUMNS =
  "id, user_id, title, city, country, lat, lng, start_date, end_date, schedule_note, details, status, created_at";

const FULL_POST_SELECT_INNER = `${FULL_POST_COLUMNS}, profiles!inner ( display_name, avatar_url ), join_me_replies ( id, user_id, intent, spots_requested )`;
const FULL_POST_SELECT_FK = `${FULL_POST_COLUMNS}, profiles!join_me_posts_user_id_fkey ( display_name, avatar_url ), join_me_replies ( id, user_id, intent, spots_requested )`;

const LEGACY_POST_SELECT_INNER = `${LEGACY_POST_COLUMNS}, profiles!inner ( display_name, avatar_url ), join_me_replies ( id, user_id, intent )`;
const LEGACY_POST_SELECT_FK = `${LEGACY_POST_COLUMNS}, profiles!join_me_posts_user_id_fkey ( display_name, avatar_url ), join_me_replies ( id, user_id, intent )`;

const FULL_REPLY_COLUMNS =
  "id, post_id, user_id, body, intent, spots_requested, photo_url, reply_kind, created_at";
const LEGACY_REPLY_COLUMNS = "id, post_id, user_id, body, intent, created_at";

const FULL_REPLY_SELECT_INNER = `${FULL_REPLY_COLUMNS}, profiles!inner ( display_name, avatar_url )`;
const FULL_REPLY_SELECT_FK = `${FULL_REPLY_COLUMNS}, profiles!join_me_replies_user_id_fkey ( display_name, avatar_url )`;
const LEGACY_REPLY_SELECT_INNER = `${LEGACY_REPLY_COLUMNS}, profiles!inner ( display_name, avatar_url )`;
const LEGACY_REPLY_SELECT_FK = `${LEGACY_REPLY_COLUMNS}, profiles!join_me_replies_user_id_fkey ( display_name, avatar_url )`;

const VALID_REPLY_KINDS = new Set<JoinMeReplyKind>([
  "message",
  "join_request",
  "location",
  "photo",
  "split_poll",
  "system",
]);

function isMissingColumnError(
  err: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!err) return false;
  const code = err.code ?? "";
  const msg = err.message ?? "";
  return (
    code === "42703" ||
    code === "PGRST204" ||
    /column .* does not exist/i.test(msg) ||
    /Could not find the '.*' column/i.test(msg)
  );
}

function isMissingTableError(
  err: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!err) return false;
  const code = err.code ?? "";
  const msg = err.message ?? "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /relation .*join_me_posts.* does not exist/i.test(msg) ||
    /Could not find the table/i.test(msg)
  );
}

function parseNumeric(val: number | string | null | undefined): number | null {
  if (val == null || val === "") return null;
  const n = typeof val === "number" ? val : Number(val);
  return Number.isFinite(n) ? n : null;
}

function normalizePostType(
  rawType: string | null | undefined,
  totalCost: number | null,
): JoinMePostType {
  if (rawType === "share_cost") return "share_cost";
  if (rawType === "meetup") return "meetup";
  return totalCost != null && totalCost > 0 ? "share_cost" : "meetup";
}

function normalizeReplyKind(
  rawKind: string | null | undefined,
  intent: JoinMeReplyIntent,
  photoUrl: string,
): JoinMeReplyKind {
  if (rawKind && VALID_REPLY_KINDS.has(rawKind as JoinMeReplyKind)) {
    return rawKind as JoinMeReplyKind;
  }
  if (photoUrl) return "photo";
  if (intent === "join") return "join_request";
  return "message";
}

export function mapJoinMePost(row: RawJoinMeRow, fallbackName: string): JoinMePost {
  const replies = row.join_me_replies ?? [];
  const joinerSpotsByUser = new Map<string, number>();
  for (const r of replies) {
    if (r.intent === "join" && r.user_id !== row.user_id) {
      const spots = Math.max(1, Number(r.spots_requested ?? 1) || 1);
      const prev = joinerSpotsByUser.get(r.user_id) ?? 0;
      if (spots > prev) {
        joinerSpotsByUser.set(r.user_id, spots);
      }
    }
  }
  let joinerSpotsTotal = 0;
  for (const s of joinerSpotsByUser.values()) {
    joinerSpotsTotal += s;
  }

  const totalCost = parseNumeric(row.total_cost);
  const maxSpotsRaw = parseNumeric(row.max_spots);
  const maxSpots = maxSpotsRaw != null && maxSpotsRaw >= 2 ? Math.floor(maxSpotsRaw) : null;

  return {
    id: row.id,
    owner_id: row.user_id,
    owner_display_name: row.profiles?.display_name ?? fallbackName,
    owner_avatar_url: row.profiles?.avatar_url ?? "",
    post_type: normalizePostType(row.post_type, totalCost),
    category: row.category ?? "",
    title: row.title,
    city: row.city ?? "",
    country: row.country ?? "",
    meeting_point: row.meeting_point ?? "",
    destination: row.destination ?? "",
    lat: row.lat,
    lng: row.lng,
    start_date: row.start_date,
    end_date: row.end_date,
    schedule_note: row.schedule_note ?? "",
    details: row.details ?? "",
    total_cost: totalCost,
    currency: row.currency || "THB",
    max_spots: maxSpots,
    cost_tags: Array.isArray(row.cost_tags) ? row.cost_tags : [],
    vibe: row.vibe ?? "",
    bill_style: row.bill_style ?? "",
    welcome_tags: Array.isArray(row.welcome_tags) ? row.welcome_tags : [],
    is_live_now: Boolean(row.is_live_now),
    instant_join: row.instant_join ?? true,
    live_chat_enabled: row.live_chat_enabled ?? true,
    status: row.status === "closed" ? "closed" : "open",
    created_at: row.created_at,
    reply_count: replies.length,
    joiner_count: joinerSpotsByUser.size,
    joiner_spots: joinerSpotsTotal,
  };
}

export function mapJoinMeReply(row: RawReplyRow, fallbackName: string): JoinMeReply {
  const intent: JoinMeReplyIntent = row.intent === "join" ? "join" : "reply";
  const photoUrl = row.photo_url ?? "";
  return {
    id: row.id,
    post_id: row.post_id,
    author_id: row.user_id,
    author_display_name: row.profiles?.display_name ?? fallbackName,
    author_avatar_url: row.profiles?.avatar_url ?? "",
    body: row.body,
    intent,
    spots_requested: Math.max(1, Number(row.spots_requested ?? 1) || 1),
    photo_url: photoUrl,
    reply_kind: normalizeReplyKind(row.reply_kind, intent, photoUrl),
    created_at: row.created_at,
  };
}

/**
 * Fetch all Join Me posts along with owner profile and reply/joiner counts.
 * Gracefully falls back if the Share Cost / Meetup columns haven't been
 * migrated in Supabase yet, and returns `schemaMissing: true` if the
 * `join_me_posts` table itself does not exist.
 */
export async function fetchJoinMePosts(
  supabase: SupabaseClient<Database>,
  fallbackName: string,
): Promise<{ posts: JoinMePost[]; schemaMissing: boolean }> {
  let res = await supabase
    .from("join_me_posts")
    .select(FULL_POST_SELECT_INNER)
    .order("created_at", { ascending: false });

  if (res.error && res.error.code === "PGRST201") {
    res = await supabase
      .from("join_me_posts")
      .select(FULL_POST_SELECT_FK)
      .order("created_at", { ascending: false });
  }

  // Fallback for pre-migration DB where new Share Cost / Meetup columns don't exist yet.
  if (res.error && isMissingColumnError(res.error)) {
    let legacyRes = await supabase
      .from("join_me_posts")
      .select(LEGACY_POST_SELECT_INNER)
      .order("created_at", { ascending: false });

    if (legacyRes.error && legacyRes.error.code === "PGRST201") {
      legacyRes = await supabase
        .from("join_me_posts")
        .select(LEGACY_POST_SELECT_FK)
        .order("created_at", { ascending: false });
    }
    res = legacyRes as unknown as typeof res;
  }

  if (res.error) {
    return { posts: [], schemaMissing: isMissingTableError(res.error) };
  }

  const rows = (res.data ?? []) as unknown as RawJoinMeRow[];
  return {
    posts: rows.map((r) => mapJoinMePost(r, fallbackName)),
    schemaMissing: false,
  };
}

/**
 * Fetch replies for a single Join Me post with graceful fallback for
 * pre-migration schemas missing `spots_requested` / `photo_url` / `reply_kind`.
 */
export async function fetchJoinMeReplies(
  supabase: SupabaseClient<Database>,
  postId: string,
  fallbackName: string,
): Promise<{ replies: JoinMeReply[]; error: string | null }> {
  let res = await supabase
    .from("join_me_replies")
    .select(FULL_REPLY_SELECT_INNER)
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (res.error && res.error.code === "PGRST201") {
    res = await supabase
      .from("join_me_replies")
      .select(FULL_REPLY_SELECT_FK)
      .eq("post_id", postId)
      .order("created_at", { ascending: true });
  }

  if (res.error && isMissingColumnError(res.error)) {
    let legacyRes = await supabase
      .from("join_me_replies")
      .select(LEGACY_REPLY_SELECT_INNER)
      .eq("post_id", postId)
      .order("created_at", { ascending: true });

    if (legacyRes.error && legacyRes.error.code === "PGRST201") {
      legacyRes = await supabase
        .from("join_me_replies")
        .select(LEGACY_REPLY_SELECT_FK)
        .eq("post_id", postId)
        .order("created_at", { ascending: true });
    }
    res = legacyRes as unknown as typeof res;
  }

  if (res.error) {
    return { replies: [], error: res.error.message };
  }

  const rows = (res.data ?? []) as unknown as RawReplyRow[];
  return {
    replies: rows.map((r) => mapJoinMeReply(r, fallbackName)),
    error: null,
  };
}

export async function fetchJoinMePostById(
  supabase: SupabaseClient<Database>,
  id: string,
  fallbackName: string,
): Promise<{ post: JoinMePost | null; replies: JoinMeReply[]; schemaMissing: boolean }> {
  const fetchPost = async () => {
    let res = await supabase
      .from("join_me_posts")
      .select(FULL_POST_SELECT_INNER)
      .eq("id", id)
      .maybeSingle();

    if (res.error && res.error.code === "PGRST201") {
      res = await supabase
        .from("join_me_posts")
        .select(FULL_POST_SELECT_FK)
        .eq("id", id)
        .maybeSingle();
    }

    if (res.error && isMissingColumnError(res.error)) {
      let legacyRes = await supabase
        .from("join_me_posts")
        .select(LEGACY_POST_SELECT_INNER)
        .eq("id", id)
        .maybeSingle();

      if (legacyRes.error && legacyRes.error.code === "PGRST201") {
        legacyRes = await supabase
          .from("join_me_posts")
          .select(LEGACY_POST_SELECT_FK)
          .eq("id", id)
          .maybeSingle();
      }
      res = legacyRes as unknown as typeof res;
    }

    return res;
  };

  const [postRes, repliesResult] = await Promise.all([
    fetchPost(),
    fetchJoinMeReplies(supabase, id, fallbackName),
  ]);

  if (postRes.error) {
    return {
      post: null,
      replies: [],
      schemaMissing: isMissingTableError(postRes.error),
    };
  }

  if (!postRes.data) {
    return { post: null, replies: [], schemaMissing: false };
  }

  const post = mapJoinMePost(postRes.data as unknown as RawJoinMeRow, fallbackName);
  return { post, replies: repliesResult.replies, schemaMissing: false };
}

export interface JoinMePostInput {
  post_type?: JoinMePostType;
  category?: string;
  title: string;
  city: string;
  country?: string;
  meeting_point?: string;
  destination?: string;
  lat: number;
  lng: number;
  start_date: string;
  end_date?: string | null;
  schedule_note?: string;
  details?: string;
  total_cost?: number | null;
  currency?: string;
  max_spots?: number | null;
  cost_tags?: string[];
  vibe?: string;
  bill_style?: string;
  welcome_tags?: string[];
  is_live_now?: boolean;
  instant_join?: boolean;
  live_chat_enabled?: boolean;
}

/**
 * Insert a new Join Me / Share Cost / Meetup post with automatic fallback
 * to legacy columns if the DB migration hasn't been applied yet.
 */
export async function insertJoinMePost(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: JoinMePostInput,
  fallbackName: string,
): Promise<{ post: JoinMePost | null; error: string | null; usedLegacySchema: boolean }> {
  const legacyPayload = {
    user_id: userId,
    title: input.title.trim(),
    city: input.city.trim(),
    country: (input.country ?? "").trim(),
    lat: input.lat,
    lng: input.lng,
    start_date: input.start_date,
    end_date: input.end_date || null,
    schedule_note: (input.schedule_note ?? "").trim(),
    details: (input.details ?? "").trim(),
  };

  const fullPayload = {
    ...legacyPayload,
    post_type: input.post_type ?? "meetup",
    category: (input.category ?? "").trim(),
    meeting_point: (input.meeting_point ?? "").trim(),
    destination: (input.destination ?? "").trim(),
    total_cost: input.total_cost ?? null,
    currency: (input.currency ?? "THB").trim() || "THB",
    max_spots: input.max_spots ?? null,
    cost_tags: input.cost_tags ?? [],
    vibe: (input.vibe ?? "").trim(),
    bill_style: (input.bill_style ?? "").trim(),
    welcome_tags: input.welcome_tags ?? [],
    is_live_now: Boolean(input.is_live_now),
    instant_join: input.instant_join ?? true,
    live_chat_enabled: input.live_chat_enabled ?? true,
  };

  let usedLegacySchema = false;
  let res = await supabase
    .from("join_me_posts")
    .insert(fullPayload)
    .select(FULL_POST_COLUMNS)
    .single();

  if (res.error && isMissingColumnError(res.error)) {
    usedLegacySchema = true;
    const legacyRes = await supabase
      .from("join_me_posts")
      .insert(legacyPayload)
      .select(LEGACY_POST_COLUMNS)
      .single();
    res = legacyRes as unknown as typeof res;
  }

  if (res.error || !res.data) {
    return {
      post: null,
      error: res.error?.message ?? "Failed to create post",
      usedLegacySchema,
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, avatar_url")
    .eq("id", userId)
    .maybeSingle();

  const row = res.data as unknown as RawJoinMeRow;
  const mergedRow: RawJoinMeRow = usedLegacySchema
    ? {
        ...row,
        post_type: fullPayload.post_type,
        category: fullPayload.category,
        meeting_point: fullPayload.meeting_point,
        destination: fullPayload.destination,
        total_cost: fullPayload.total_cost,
        currency: fullPayload.currency,
        max_spots: fullPayload.max_spots,
        cost_tags: fullPayload.cost_tags,
        vibe: fullPayload.vibe,
        bill_style: fullPayload.bill_style,
        welcome_tags: fullPayload.welcome_tags,
        is_live_now: fullPayload.is_live_now,
        instant_join: fullPayload.instant_join,
        live_chat_enabled: fullPayload.live_chat_enabled,
        profiles: profile ?? null,
        join_me_replies: [],
      }
    : {
        ...row,
        profiles: profile ?? null,
        join_me_replies: [],
      };

  return {
    post: mapJoinMePost(mergedRow, fallbackName),
    error: null,
    usedLegacySchema,
  };
}

/**
 * Update an existing Join Me / Share Cost / Meetup post with graceful
 * fallback to legacy columns if the DB migration hasn't been run yet.
 */
export async function updateJoinMePost(
  supabase: SupabaseClient<Database>,
  existingPost: JoinMePost,
  input: JoinMePostInput,
): Promise<{ post: JoinMePost | null; error: string | null; usedLegacySchema: boolean }> {
  const legacyPayload = {
    title: input.title.trim(),
    city: input.city.trim(),
    country: (input.country ?? "").trim(),
    lat: input.lat,
    lng: input.lng,
    start_date: input.start_date,
    end_date: input.end_date || null,
    schedule_note: (input.schedule_note ?? "").trim(),
    details: (input.details ?? "").trim(),
  };

  const fullPayload = {
    ...legacyPayload,
    post_type: input.post_type ?? existingPost.post_type,
    category: (input.category ?? existingPost.category).trim(),
    meeting_point: (input.meeting_point ?? existingPost.meeting_point).trim(),
    destination: (input.destination ?? existingPost.destination).trim(),
    total_cost: input.total_cost !== undefined ? input.total_cost : existingPost.total_cost,
    currency: (input.currency ?? existingPost.currency).trim() || "THB",
    max_spots: input.max_spots !== undefined ? input.max_spots : existingPost.max_spots,
    cost_tags: input.cost_tags ?? existingPost.cost_tags,
    vibe: (input.vibe ?? existingPost.vibe).trim(),
    bill_style: (input.bill_style ?? existingPost.bill_style).trim(),
    welcome_tags: input.welcome_tags ?? existingPost.welcome_tags,
    is_live_now: input.is_live_now !== undefined ? input.is_live_now : existingPost.is_live_now,
    instant_join:
      input.instant_join !== undefined ? input.instant_join : existingPost.instant_join,
    live_chat_enabled:
      input.live_chat_enabled !== undefined
        ? input.live_chat_enabled
        : existingPost.live_chat_enabled,
  };

  let usedLegacySchema = false;
  let res = await supabase
    .from("join_me_posts")
    .update(fullPayload)
    .eq("id", existingPost.id)
    .select(FULL_POST_COLUMNS)
    .single();

  if (res.error && isMissingColumnError(res.error)) {
    usedLegacySchema = true;
    const legacyRes = await supabase
      .from("join_me_posts")
      .update(legacyPayload)
      .eq("id", existingPost.id)
      .select(LEGACY_POST_COLUMNS)
      .single();
    res = legacyRes as unknown as typeof res;
  }

  if (res.error || !res.data) {
    return {
      post: null,
      error: res.error?.message ?? "Failed to update post",
      usedLegacySchema,
    };
  }

  const row = res.data as unknown as RawJoinMeRow;
  const updated: JoinMePost = {
    ...existingPost,
    post_type: usedLegacySchema
      ? fullPayload.post_type
      : normalizePostType(row.post_type, parseNumeric(row.total_cost)),
    category: usedLegacySchema ? fullPayload.category : (row.category ?? ""),
    title: row.title,
    city: row.city ?? "",
    country: row.country ?? "",
    meeting_point: usedLegacySchema ? fullPayload.meeting_point : (row.meeting_point ?? ""),
    destination: usedLegacySchema ? fullPayload.destination : (row.destination ?? ""),
    lat: row.lat,
    lng: row.lng,
    start_date: row.start_date,
    end_date: row.end_date,
    schedule_note: row.schedule_note ?? "",
    details: row.details ?? "",
    total_cost: usedLegacySchema ? fullPayload.total_cost : parseNumeric(row.total_cost),
    currency: usedLegacySchema ? fullPayload.currency : (row.currency || "THB"),
    max_spots: usedLegacySchema
      ? fullPayload.max_spots
      : (parseNumeric(row.max_spots) ?? null),
    cost_tags: usedLegacySchema
      ? fullPayload.cost_tags
      : Array.isArray(row.cost_tags)
        ? row.cost_tags
        : [],
    vibe: usedLegacySchema ? fullPayload.vibe : (row.vibe ?? ""),
    bill_style: usedLegacySchema ? fullPayload.bill_style : (row.bill_style ?? ""),
    welcome_tags: usedLegacySchema
      ? fullPayload.welcome_tags
      : Array.isArray(row.welcome_tags)
        ? row.welcome_tags
        : [],
    is_live_now: usedLegacySchema ? fullPayload.is_live_now : Boolean(row.is_live_now),
    instant_join: usedLegacySchema ? fullPayload.instant_join : (row.instant_join ?? true),
    live_chat_enabled: usedLegacySchema
      ? fullPayload.live_chat_enabled
      : (row.live_chat_enabled ?? true),
    status: row.status === "closed" ? "closed" : "open",
  };

  return { post: updated, error: null, usedLegacySchema };
}

export interface JoinMeReplyInput {
  body: string;
  intent?: JoinMeReplyIntent;
  spots_requested?: number;
  photo_url?: string;
  reply_kind?: JoinMeReplyKind;
}

/**
 * Insert a new Join Me reply / join request / live chat message with graceful
 * fallback to legacy columns if the DB migration hasn't been applied yet.
 */
export async function insertJoinMeReply(
  supabase: SupabaseClient<Database>,
  postId: string,
  userId: string,
  input: JoinMeReplyInput,
  fallbackName: string,
): Promise<{ reply: JoinMeReply | null; error: string | null; usedLegacySchema: boolean }> {
  const intent: JoinMeReplyIntent = input.intent === "join" ? "join" : "reply";
  const spotsRequested = Math.max(1, Math.min(20, Math.floor(input.spots_requested ?? 1)));
  const photoUrl = (input.photo_url ?? "").trim();
  const replyKind: JoinMeReplyKind =
    input.reply_kind ??
    (photoUrl ? "photo" : intent === "join" ? "join_request" : "message");

  const legacyPayload = {
    post_id: postId,
    user_id: userId,
    body: input.body.trim(),
    intent,
  };

  const fullPayload = {
    ...legacyPayload,
    spots_requested: spotsRequested,
    photo_url: photoUrl,
    reply_kind: replyKind,
  };

  let usedLegacySchema = false;
  let res = await supabase
    .from("join_me_replies")
    .insert(fullPayload)
    .select(FULL_REPLY_COLUMNS)
    .single();

  if (res.error && isMissingColumnError(res.error)) {
    usedLegacySchema = true;
    const legacyRes = await supabase
      .from("join_me_replies")
      .insert(legacyPayload)
      .select(LEGACY_REPLY_COLUMNS)
      .single();
    res = legacyRes as unknown as typeof res;
  }

  if (res.error || !res.data) {
    return {
      reply: null,
      error: res.error?.message ?? "Failed to post reply",
      usedLegacySchema,
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, avatar_url")
    .eq("id", userId)
    .maybeSingle();

  const row = res.data as unknown as RawReplyRow;
  const mergedRow: RawReplyRow = usedLegacySchema
    ? {
        ...row,
        spots_requested: spotsRequested,
        photo_url: photoUrl,
        reply_kind: replyKind,
        profiles: profile ?? null,
      }
    : {
        ...row,
        profiles: profile ?? null,
      };

  return {
    reply: mapJoinMeReply(mergedRow, fallbackName),
    error: null,
    usedLegacySchema,
  };
}
