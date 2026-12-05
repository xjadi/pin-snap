import type { PinFilter } from "@/lib/pin";

export type JoinMeStatus = "open" | "closed";
export type JoinMePostType = "share_cost" | "meetup";
export type JoinMeReplyIntent = "join" | "reply";
export type JoinMeReplyKind =
  | "message"
  | "join_request"
  | "location"
  | "photo"
  | "split_poll"
  | "system";

export type ShareCostCategoryId =
  | "boat_ferry"
  | "car_van"
  | "full_charter"
  | "group_meal";

export type MeetupVibeId =
  | "party_drinks"
  | "sunset_chill"
  | "photo_walk"
  | "food_crawl"
  | "coffee_hangout";

export type BillStyleId =
  | "pay_own"
  | "split_rounds"
  | "free_hangout"
  | "even_split";

export type CostTagId =
  | "fuel_included"
  | "park_fee_separate"
  | "gear_included"
  | "cash_split";

export type WelcomeTagId =
  | "non_smoking"
  | "snorkel_gear"
  | "en_th"
  | "punctual"
  | "solo_welcome"
  | "photo_friendly";

export type CurrencyCode = "THB" | "USD" | "EUR" | "JPY" | "GBP";

export interface JoinMePreset<T extends string = string> {
  id: T;
  icon: string;
  materialIcon: string;
  labelEn: string;
  labelTh: string;
}

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  labelEn: string;
  labelTh: string;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: "THB", symbol: "฿", labelEn: "THB (฿)", labelTh: "บาท (฿)" },
  { code: "USD", symbol: "$", labelEn: "USD ($)", labelTh: "ดอลลาร์ ($)" },
  { code: "EUR", symbol: "€", labelEn: "EUR (€)", labelTh: "ยูโร (€)" },
  { code: "JPY", symbol: "¥", labelEn: "JPY (¥)", labelTh: "เยน (¥)" },
  { code: "GBP", symbol: "£", labelEn: "GBP (£)", labelTh: "ปอนด์ (£)" },
];

export const SHARE_COST_CATEGORIES: JoinMePreset<ShareCostCategoryId>[] = [
  {
    id: "boat_ferry",
    icon: "⛵",
    materialIcon: "directions_boat",
    labelEn: "Boat / Ferry",
    labelTh: "เรือ / เฟอร์รี่",
  },
  {
    id: "car_van",
    icon: "🚐",
    materialIcon: "airport_shuttle",
    labelEn: "Car / Van",
    labelTh: "รถตู้ / รถยนต์",
  },
  {
    id: "full_charter",
    icon: "🗺️",
    materialIcon: "map",
    labelEn: "Full Charter",
    labelTh: "เหมาลำ / เหมาคัน",
  },
  {
    id: "group_meal",
    icon: "🍜",
    materialIcon: "ramen_dining",
    labelEn: "Group Meal",
    labelTh: "หารค่าอาหาร",
  },
];

export const MEETUP_VIBES: JoinMePreset<MeetupVibeId>[] = [
  {
    id: "party_drinks",
    icon: "🍹",
    materialIcon: "local_bar",
    labelEn: "Party & Drinks",
    labelTh: "ปาร์ตี้ & ดริงก์",
  },
  {
    id: "sunset_chill",
    icon: "🌅",
    materialIcon: "wb_twilight",
    labelEn: "Sunset & Chill",
    labelTh: "ชมพระอาทิตย์ตก & ชิล",
  },
  {
    id: "photo_walk",
    icon: "📷",
    materialIcon: "photo_camera",
    labelEn: "Photo Walk",
    labelTh: "เดินถ่ายรูป",
  },
  {
    id: "food_crawl",
    icon: "🍜",
    materialIcon: "ramen_dining",
    labelEn: "Food Crawl",
    labelTh: "ตะลุยกิน",
  },
  {
    id: "coffee_hangout",
    icon: "☕",
    materialIcon: "local_cafe",
    labelEn: "Coffee Hangout",
    labelTh: "นั่งคาเฟ่",
  },
];

export const COST_TAG_PRESETS: JoinMePreset<CostTagId>[] = [
  {
    id: "fuel_included",
    icon: "⛽",
    materialIcon: "local_gas_station",
    labelEn: "Fuel Included",
    labelTh: "รวมค่าน้ำมัน",
  },
  {
    id: "park_fee_separate",
    icon: "🏞️",
    materialIcon: "park",
    labelEn: "Park Fee Separate",
    labelTh: "ไม่รวมค่าเข้าอุทยาน",
  },
  {
    id: "gear_included",
    icon: "🤿",
    materialIcon: "scuba_diving",
    labelEn: "Gear Included",
    labelTh: "รวมอุปกรณ์",
  },
  {
    id: "cash_split",
    icon: "💵",
    materialIcon: "payments",
    labelEn: "Cash / PromptPay Split",
    labelTh: "หารสด / พร้อมเพย์",
  },
];

export const BILL_STYLE_PRESETS: JoinMePreset<BillStyleId>[] = [
  {
    id: "pay_own",
    icon: "🧾",
    materialIcon: "receipt_long",
    labelEn: "Pay Your Own",
    labelTh: "จ่ายของตัวเอง",
  },
  {
    id: "split_rounds",
    icon: "🍻",
    materialIcon: "local_bar",
    labelEn: "Split Rounds",
    labelTh: "หารเป็นรอบ",
  },
  {
    id: "free_hangout",
    icon: "🎉",
    materialIcon: "celebration",
    labelEn: "Free Hangout",
    labelTh: "ฟรี / นั่งชิล",
  },
  {
    id: "even_split",
    icon: "➗",
    materialIcon: "payments",
    labelEn: "Split Evenly",
    labelTh: "หารเท่ากัน",
  },
];

export const SHARE_SAFETY_TAG_PRESETS: JoinMePreset<WelcomeTagId>[] = [
  {
    id: "non_smoking",
    icon: "🚭",
    materialIcon: "smoke_free",
    labelEn: "Non-smoking",
    labelTh: "ปลอดบุหรี่",
  },
  {
    id: "snorkel_gear",
    icon: "🤿",
    materialIcon: "scuba_diving",
    labelEn: "Snorkel Gear",
    labelTh: "อุปกรณ์ดำน้ำ",
  },
  {
    id: "en_th",
    icon: "🇺🇸🇹🇭",
    materialIcon: "translate",
    labelEn: "EN & TH",
    labelTh: "EN & TH",
  },
  {
    id: "punctual",
    icon: "⏰",
    materialIcon: "alarm",
    labelEn: "Punctual",
    labelTh: "ตรงเวลา",
  },
];

export const MEETUP_WELCOME_TAG_PRESETS: JoinMePreset<WelcomeTagId>[] = [
  {
    id: "solo_welcome",
    icon: "👋",
    materialIcon: "person_add",
    labelEn: "Solo Travelers Welcome",
    labelTh: "ยินดีต้อนรับสายเที่ยวคนเดียว",
  },
  {
    id: "en_th",
    icon: "🇺🇸🇹🇭",
    materialIcon: "translate",
    labelEn: "EN & TH",
    labelTh: "EN & TH",
  },
  {
    id: "photo_friendly",
    icon: "📸",
    materialIcon: "photo_camera",
    labelEn: "Photo Friendly",
    labelTh: "สายถ่ายรูป",
  },
];

export const WELCOME_TAG_PRESETS: JoinMePreset<WelcomeTagId>[] = [
  ...SHARE_SAFETY_TAG_PRESETS,
  ...MEETUP_WELCOME_TAG_PRESETS.filter(
    (p) => !SHARE_SAFETY_TAG_PRESETS.some((s) => s.id === p.id),
  ),
];

export interface JoinMePost {
  id: string;
  owner_id: string;
  owner_display_name: string;
  owner_avatar_url: string;
  post_type: JoinMePostType;
  category: string;
  title: string;
  city: string;
  country: string;
  meeting_point: string;
  destination: string;
  lat: number;
  lng: number;
  start_date: string; // YYYY-MM-DD
  end_date: string | null; // YYYY-MM-DD
  schedule_note: string;
  details: string;
  total_cost: number | null;
  currency: string;
  max_spots: number | null;
  cost_tags: string[];
  vibe: string;
  bill_style: string;
  welcome_tags: string[];
  is_live_now: boolean;
  instant_join: boolean;
  live_chat_enabled: boolean;
  status: JoinMeStatus;
  created_at: string;
  reply_count: number;
  joiner_count: number;
  joiner_spots: number;
}

export interface JoinMeReply {
  id: string;
  post_id: string;
  author_id: string;
  author_display_name: string;
  author_avatar_url: string;
  body: string;
  intent: JoinMeReplyIntent;
  spots_requested: number;
  photo_url: string;
  reply_kind: JoinMeReplyKind;
  created_at: string;
}

const KEY = (s: string) => (s ?? "").trim();

export function filterJoinMePosts(
  posts: JoinMePost[],
  f: PinFilter | null,
): JoinMePost[] {
  if (!f) return posts;
  if (f.type === "country") {
    return posts.filter((p) => KEY(p.country) === f.value);
  }
  return posts.filter((p) => KEY(p.city) === f.value);
}

export function filterJoinMeByType(
  posts: JoinMePost[],
  postType: "all" | JoinMePostType,
): JoinMePost[] {
  if (postType === "all") return posts;
  return posts.filter((p) => p.post_type === postType);
}

/** Return currency symbol for an ISO code (defaults to ฿). */
export function currencySymbol(currency?: string | null): string {
  const code = (currency ?? "THB").trim().toUpperCase();
  const match = CURRENCY_OPTIONS.find((c) => c.code === code);
  if (match) return match.symbol;
  return code || "฿";
}

/** Format a numeric amount with its currency symbol, e.g. `฿650` or `$45`. */
export function formatCurrencyAmount(
  amount: number,
  currency: string = "THB",
  locale: string = "en",
): string {
  const rounded = Math.round(amount);
  const formatted = rounded.toLocaleString(locale === "th" ? "th-TH" : "en-US");
  return `${currencySymbol(currency)}${formatted}`;
}

/**
 * Calculate estimated cost per person given a total cost and total group size
 * (including host). Returns `null` when cost or group size isn't valid.
 */
export function calculateCostPerPerson(
  totalCost: number | null | undefined,
  groupSize: number | null | undefined,
): number | null {
  if (
    totalCost == null ||
    !Number.isFinite(totalCost) ||
    totalCost <= 0 ||
    groupSize == null ||
    !Number.isFinite(groupSize) ||
    groupSize < 2
  ) {
    return null;
  }
  return Math.round(totalCost / Math.floor(groupSize));
}

/**
 * Total spots currently occupied (host = 1 + joiners' requested spots).
 */
export function calculateSpotsFilled(
  post: Pick<JoinMePost, "joiner_spots" | "joiner_count">,
): number {
  const joiners = Math.max(post.joiner_spots ?? 0, post.joiner_count ?? 0);
  return 1 + joiners;
}

/**
 * Remaining open spots, or `null` when the post has no group size cap.
 */
export function calculateSpotsRemaining(
  post: Pick<JoinMePost, "max_spots" | "joiner_spots" | "joiner_count">,
): number | null {
  if (post.max_spots == null || post.max_spots < 2) return null;
  return Math.max(0, post.max_spots - calculateSpotsFilled(post));
}

/** True when the post is closed or has reached its max_spots cap. */
export function isPostFull(
  post: Pick<JoinMePost, "max_spots" | "joiner_spots" | "joiner_count" | "status">,
): boolean {
  if (post.status === "closed") return true;
  const remaining = calculateSpotsRemaining(post);
  return remaining !== null && remaining <= 0;
}

export function formatPresetLabel(
  presets: ReadonlyArray<JoinMePreset>,
  id: string,
  locale: string = "en",
): { icon: string; materialIcon: string; label: string } {
  const preset = presets.find((p) => p.id === id);
  if (preset) {
    return {
      icon: preset.icon,
      materialIcon: preset.materialIcon,
      label: locale === "th" ? preset.labelTh : preset.labelEn,
    };
  }
  return { icon: "✦", materialIcon: "label", label: id };
}

export function formatCategory(id: string, locale: string = "en") {
  return formatPresetLabel(SHARE_COST_CATEGORIES, id, locale);
}

export function formatMeetupVibe(id: string, locale: string = "en") {
  return formatPresetLabel(MEETUP_VIBES, id, locale);
}

export function formatCostTag(id: string, locale: string = "en") {
  return formatPresetLabel(COST_TAG_PRESETS, id, locale);
}

export function formatBillStyle(id: string, locale: string = "en") {
  return formatPresetLabel(BILL_STYLE_PRESETS, id, locale);
}

export function formatWelcomeTag(id: string, locale: string = "en") {
  return formatPresetLabel(WELCOME_TAG_PRESETS, id, locale);
}

/** Compute bounding box [min, max] (lng/lat) for any array of lat/lng points. */
export function pointsBounds(
  points: Array<{ lat: number; lng: number }>,
): [[number, number], [number, number]] | null {
  if (points.length === 0) return null;
  let minLng = points[0].lng;
  let maxLng = points[0].lng;
  let minLat = points[0].lat;
  let maxLat = points[0].lat;
  for (const p of points) {
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
  }
  if (minLng === maxLng) {
    minLng -= 0.05;
    maxLng += 0.05;
  }
  if (minLat === maxLat) {
    minLat -= 0.05;
    maxLat += 0.05;
  }
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

/**
 * Format a YYYY-MM-DD calendar date without timezone drift by reading the
 * literal calendar components and formatting in UTC.
 */
function formatCalendarDate(ymd: string, locale: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return ymd;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const d = new Date(Date.UTC(year, month, day));
  if (Number.isNaN(d.getTime())) return ymd;
  try {
    return new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(d);
  } catch {
    return ymd;
  }
}

export function formatScheduleRange(
  startDate: string,
  endDate: string | null,
  locale: string = "en",
): string {
  const start = formatCalendarDate(startDate, locale);
  if (!endDate || endDate === startDate) return start;
  const end = formatCalendarDate(endDate, locale);
  return `${start} – ${end}`;
}

export function formatRelativeTimestamp(iso: string, locale: string = "en"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  try {
    return new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-US", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

/** Return today's local calendar date as YYYY-MM-DD. */
export function todayLocalYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** True if the schedule hasn't ended yet (end_date or start_date >= today). */
export function isUpcomingPost(post: Pick<JoinMePost, "start_date" | "end_date">): boolean {
  const compareDate = post.end_date || post.start_date;
  return compareDate >= todayLocalYmd();
}
