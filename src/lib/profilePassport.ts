import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types";

export type GenderOption = "men" | "women" | "lgbtq" | "unspecified";

export interface GenderOptionMeta {
  id: GenderOption;
  labelKey: string;
  defaultLabel: string;
  icon: "male" | "female" | "transgender" | "help_outline";
  avatarPath: string;
}

export const GENDER_OPTIONS: readonly GenderOptionMeta[] = [
  {
    id: "men",
    labelKey: "genderMen",
    defaultLabel: "Men",
    icon: "male",
    avatarPath: "/images/passport/men.png",
  },
  {
    id: "women",
    labelKey: "genderWomen",
    defaultLabel: "Women",
    icon: "female",
    avatarPath: "/images/passport/women.png",
  },
  {
    id: "lgbtq",
    labelKey: "genderLgbtq",
    defaultLabel: "LGBTQ+",
    icon: "transgender",
    avatarPath: "/images/passport/lgbtq.png",
  },
  {
    id: "unspecified",
    labelKey: "genderUnspecified",
    defaultLabel: "Unspecified",
    icon: "help_outline",
    avatarPath: "/images/passport/unspecified.png",
  },
] as const;

const VALID_GENDERS = new Set<GenderOption>([
  "men",
  "women",
  "lgbtq",
  "unspecified",
]);

export function normalizeGender(raw: string | null | undefined): GenderOption {
  if (raw && VALID_GENDERS.has(raw as GenderOption)) {
    return raw as GenderOption;
  }
  return "men";
}

export function getDefaultGenderAvatar(gender: GenderOption): string {
  return `/images/passport/${normalizeGender(gender)}.png`;
}

export function isDefaultGenderAvatar(url: string | null | undefined): boolean {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return true;
  return GENDER_OPTIONS.some((option) => option.avatarPath === trimmed);
}

export function hasCustomPassportAvatar(
  url: string | null | undefined,
): boolean {
  const trimmed = (url ?? "").trim();
  return Boolean(trimmed) && !isDefaultGenderAvatar(trimmed);
}

export function resolvePassportAvatar(
  avatarUrl: string | null | undefined,
  gender: GenderOption = "men",
): string {
  const trimmed = (avatarUrl ?? "").trim();
  if (trimmed && !isDefaultGenderAvatar(trimmed)) {
    return trimmed;
  }
  return getDefaultGenderAvatar(gender);
}

export type TravelInterestId =
  | "photo_walk"
  | "food_crawl"
  | "island_hop"
  | "trails"
  | "cafes"
  | "nightlife";

export interface TravelInterestMeta {
  id: TravelInterestId;
  labelKey: string;
  defaultLabel: string;
  icon:
    | "photo_camera"
    | "ramen_dining"
    | "scuba_diving"
    | "hiking"
    | "local_cafe"
    | "nightlife";
}

export const TRAVEL_INTERESTS: readonly TravelInterestMeta[] = [
  {
    id: "photo_walk",
    labelKey: "interestPhotoWalk",
    defaultLabel: "Photo Walk",
    icon: "photo_camera",
  },
  {
    id: "food_crawl",
    labelKey: "interestFoodCrawl",
    defaultLabel: "Food Crawl",
    icon: "ramen_dining",
  },
  {
    id: "island_hop",
    labelKey: "interestIslandHop",
    defaultLabel: "Island Hop",
    icon: "scuba_diving",
  },
  {
    id: "trails",
    labelKey: "interestTrails",
    defaultLabel: "Trails",
    icon: "hiking",
  },
  {
    id: "cafes",
    labelKey: "interestCafes",
    defaultLabel: "Cafes",
    icon: "local_cafe",
  },
  {
    id: "nightlife",
    labelKey: "interestNightlife",
    defaultLabel: "Nightlife",
    icon: "nightlife",
  },
] as const;

export const FLAG_VIEWBOX = "0 0 36 24";

export type FlagSvgElement =
  | {
      tag: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      fill: string;
      rx?: number;
    }
  | {
      tag: "circle";
      cx: number;
      cy: number;
      r: number;
      fill: string;
      stroke?: string;
      strokeWidth?: number;
    }
  | {
      tag: "polygon";
      points: string;
      fill: string;
    }
  | {
      tag: "path";
      d: string;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      strokeLinecap?: "butt" | "round" | "square";
    }
  | {
      tag: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      strokeWidth: number;
    };

export interface NationalityOption {
  code: string;
  name: string;
  countryName: string;
  nameTh: string;
  flagElements: readonly FlagSvgElement[];
}

function miniUnionJack(w: number, h: number): FlagSvgElement[] {
  const cx = w / 2;
  const cy = h / 2;
  return [
    { tag: "rect", x: 0, y: 0, width: w, height: h, fill: "#012169" },
    { tag: "line", x1: 0, y1: 0, x2: w, y2: h, stroke: "#FFFFFF", strokeWidth: 2.2 },
    { tag: "line", x1: w, y1: 0, x2: 0, y2: h, stroke: "#FFFFFF", strokeWidth: 2.2 },
    { tag: "line", x1: 0, y1: 0, x2: w, y2: h, stroke: "#C8102E", strokeWidth: 0.9 },
    { tag: "line", x1: w, y1: 0, x2: 0, y2: h, stroke: "#C8102E", strokeWidth: 0.9 },
    { tag: "rect", x: 0, y: cy - 1.7, width: w, height: 3.4, fill: "#FFFFFF" },
    { tag: "rect", x: cx - 1.7, y: 0, width: 3.4, height: h, fill: "#FFFFFF" },
    { tag: "rect", x: 0, y: cy - 1, width: w, height: 2, fill: "#C8102E" },
    { tag: "rect", x: cx - 1, y: 0, width: 2, height: h, fill: "#C8102E" },
  ];
}

const US_STARS: FlagSvgElement[] = [
  // 3 rows of 4 stars + 2 staggered rows of 3 stars for a crisp mini canton
  ...[2.4, 5.6, 8.8, 12.0].flatMap((x) =>
    [2.2, 6.4, 10.6].map(
      (y): FlagSvgElement => ({ tag: "circle", cx: x, cy: y, r: 0.55, fill: "#FFFFFF" }),
    ),
  ),
  ...[4.0, 7.2, 10.4].flatMap((x) =>
    [4.3, 8.5].map(
      (y): FlagSvgElement => ({ tag: "circle", cx: x, cy: y, r: 0.55, fill: "#FFFFFF" }),
    ),
  ),
];

export const NATIONALITIES: readonly NationalityOption[] = [
  {
    code: "TH",
    name: "Thai",
    countryName: "Thailand",
    nameTh: "ไทย",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#A51931" },
      { tag: "rect", x: 0, y: 4, width: 36, height: 16, fill: "#F4F5F8" },
      { tag: "rect", x: 0, y: 8, width: 36, height: 8, fill: "#2D2A4A" },
    ],
  },
  {
    code: "JP",
    name: "Japanese",
    countryName: "Japan",
    nameTh: "ญี่ปุ่น",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#FFFFFF" },
      { tag: "circle", cx: 18, cy: 12, r: 6.4, fill: "#BC002D" },
    ],
  },
  {
    code: "PT",
    name: "Portuguese",
    countryName: "Portugal",
    nameTh: "โปรตุเกส",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 14.4, height: 24, fill: "#006600" },
      { tag: "rect", x: 14.4, y: 0, width: 21.6, height: 24, fill: "#FF0000" },
      { tag: "circle", cx: 14.4, cy: 12, r: 4.5, fill: "#FFCC00" },
      {
        tag: "path",
        d: "M12.2 9.4 H16.6 V12.5 C16.6 14 15.6 15 14.4 15.4 C13.2 15 12.2 14 12.2 12.5 Z",
        fill: "#D80027",
      },
      {
        tag: "rect",
        x: 13.3,
        y: 10.6,
        width: 2.2,
        height: 2.8,
        rx: 0.6,
        fill: "#FFFFFF",
      },
    ],
  },
  {
    code: "CH",
    name: "Swiss",
    countryName: "Switzerland",
    nameTh: "สวิตเซอร์แลนด์",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#D52B1E" },
      { tag: "rect", x: 15.5, y: 5, width: 5, height: 14, fill: "#FFFFFF" },
      { tag: "rect", x: 11, y: 9.5, width: 14, height: 5, fill: "#FFFFFF" },
    ],
  },
  {
    code: "US",
    name: "American",
    countryName: "United States",
    nameTh: "อเมริกัน",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 0, width: 36, height: 1.85, fill: "#B22234" },
      { tag: "rect", x: 0, y: 3.69, width: 36, height: 1.85, fill: "#B22234" },
      { tag: "rect", x: 0, y: 7.38, width: 36, height: 1.85, fill: "#B22234" },
      { tag: "rect", x: 0, y: 11.08, width: 36, height: 1.85, fill: "#B22234" },
      { tag: "rect", x: 0, y: 14.77, width: 36, height: 1.85, fill: "#B22234" },
      { tag: "rect", x: 0, y: 18.46, width: 36, height: 1.85, fill: "#B22234" },
      { tag: "rect", x: 0, y: 22.15, width: 36, height: 1.85, fill: "#B22234" },
      { tag: "rect", x: 0, y: 0, width: 14.8, height: 12.93, fill: "#3C3B6E" },
      ...US_STARS,
    ],
  },
  {
    code: "GB",
    name: "British",
    countryName: "United Kingdom",
    nameTh: "อังกฤษ",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#012169" },
      { tag: "line", x1: 0, y1: 0, x2: 36, y2: 24, stroke: "#FFFFFF", strokeWidth: 4.5 },
      { tag: "line", x1: 36, y1: 0, x2: 0, y2: 24, stroke: "#FFFFFF", strokeWidth: 4.5 },
      { tag: "line", x1: 0, y1: 0, x2: 36, y2: 24, stroke: "#C8102E", strokeWidth: 1.8 },
      { tag: "line", x1: 36, y1: 0, x2: 0, y2: 24, stroke: "#C8102E", strokeWidth: 1.8 },
      { tag: "rect", x: 0, y: 9, width: 36, height: 6, fill: "#FFFFFF" },
      { tag: "rect", x: 15, y: 0, width: 6, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 10.2, width: 36, height: 3.6, fill: "#C8102E" },
      { tag: "rect", x: 16.2, y: 0, width: 3.6, height: 24, fill: "#C8102E" },
    ],
  },
  {
    code: "FR",
    name: "French",
    countryName: "France",
    nameTh: "ฝรั่งเศส",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 12, height: 24, fill: "#002395" },
      { tag: "rect", x: 12, y: 0, width: 12, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 24, y: 0, width: 12, height: 24, fill: "#ED2939" },
    ],
  },
  {
    code: "DE",
    name: "German",
    countryName: "Germany",
    nameTh: "เยอรมัน",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 8, fill: "#111111" },
      { tag: "rect", x: 0, y: 8, width: 36, height: 8, fill: "#DD0000" },
      { tag: "rect", x: 0, y: 16, width: 36, height: 8, fill: "#FFCE00" },
    ],
  },
  {
    code: "IT",
    name: "Italian",
    countryName: "Italy",
    nameTh: "อิตาลี",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 12, height: 24, fill: "#009246" },
      { tag: "rect", x: 12, y: 0, width: 12, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 24, y: 0, width: 12, height: 24, fill: "#CE2B37" },
    ],
  },
  {
    code: "ES",
    name: "Spanish",
    countryName: "Spain",
    nameTh: "สเปน",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#AA151B" },
      { tag: "rect", x: 0, y: 6, width: 36, height: 12, fill: "#F1BF00" },
      { tag: "rect", x: 8.2, y: 9.2, width: 3.4, height: 4.8, rx: 0.8, fill: "#AA151B" },
      { tag: "rect", x: 9.2, y: 10.2, width: 1.4, height: 2.6, fill: "#F1BF00" },
      { tag: "rect", x: 7.4, y: 8.6, width: 5, height: 1, fill: "#C99600" },
    ],
  },
  {
    code: "KR",
    name: "Korean",
    countryName: "South Korea",
    nameTh: "เกาหลีใต้",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#FFFFFF" },
      { tag: "path", d: "M12.5 12 A5.5 5.5 0 0 1 23.5 12 Z", fill: "#CD2E3A" },
      { tag: "path", d: "M12.5 12 A5.5 5.5 0 0 0 23.5 12 Z", fill: "#0047A0" },
      { tag: "circle", cx: 15.25, cy: 12, r: 2.75, fill: "#CD2E3A" },
      { tag: "circle", cx: 20.75, cy: 12, r: 2.75, fill: "#0047A0" },
      // Corner trigrams
      { tag: "line", x1: 5.5, y1: 7.8, x2: 9.5, y2: 4.2, stroke: "#111111", strokeWidth: 1.1 },
      { tag: "line", x1: 6.7, y1: 9.1, x2: 10.7, y2: 5.5, stroke: "#111111", strokeWidth: 1.1 },
      { tag: "line", x1: 26.5, y1: 4.2, x2: 30.5, y2: 7.8, stroke: "#111111", strokeWidth: 1.1 },
      { tag: "line", x1: 25.3, y1: 5.5, x2: 29.3, y2: 9.1, stroke: "#111111", strokeWidth: 1.1 },
      { tag: "line", x1: 5.5, y1: 16.2, x2: 9.5, y2: 19.8, stroke: "#111111", strokeWidth: 1.1 },
      { tag: "line", x1: 6.7, y1: 14.9, x2: 10.7, y2: 18.5, stroke: "#111111", strokeWidth: 1.1 },
      { tag: "line", x1: 26.5, y1: 19.8, x2: 30.5, y2: 16.2, stroke: "#111111", strokeWidth: 1.1 },
      { tag: "line", x1: 25.3, y1: 18.5, x2: 29.3, y2: 14.9, stroke: "#111111", strokeWidth: 1.1 },
    ],
  },
  {
    code: "SG",
    name: "Singaporean",
    countryName: "Singapore",
    nameTh: "สิงคโปร์",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 12, fill: "#EF3340" },
      { tag: "rect", x: 0, y: 12, width: 36, height: 12, fill: "#FFFFFF" },
      { tag: "circle", cx: 8.2, cy: 6, r: 3.8, fill: "#FFFFFF" },
      { tag: "circle", cx: 9.6, cy: 6, r: 3.2, fill: "#EF3340" },
      { tag: "circle", cx: 11.4, cy: 4.1, r: 0.65, fill: "#FFFFFF" },
      { tag: "circle", cx: 13.2, cy: 5.4, r: 0.65, fill: "#FFFFFF" },
      { tag: "circle", cx: 12.5, cy: 7.4, r: 0.65, fill: "#FFFFFF" },
      { tag: "circle", cx: 10.3, cy: 7.4, r: 0.65, fill: "#FFFFFF" },
      { tag: "circle", cx: 9.6, cy: 5.4, r: 0.65, fill: "#FFFFFF" },
    ],
  },
  {
    code: "AU",
    name: "Australian",
    countryName: "Australia",
    nameTh: "ออสเตรเลีย",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#012169" },
      ...miniUnionJack(18, 12),
      { tag: "circle", cx: 9, cy: 18, r: 1.9, fill: "#FFFFFF" },
      { tag: "circle", cx: 27, cy: 5.5, r: 1.1, fill: "#FFFFFF" },
      { tag: "circle", cx: 23.5, cy: 11, r: 1.1, fill: "#FFFFFF" },
      { tag: "circle", cx: 30.5, cy: 10, r: 1.1, fill: "#FFFFFF" },
      { tag: "circle", cx: 27, cy: 18.5, r: 1.2, fill: "#FFFFFF" },
      { tag: "circle", cx: 28.8, cy: 13.5, r: 0.7, fill: "#FFFFFF" },
    ],
  },
  {
    code: "CA",
    name: "Canadian",
    countryName: "Canada",
    nameTh: "แคนาดา",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 9, height: 24, fill: "#D80621" },
      { tag: "rect", x: 9, y: 0, width: 18, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 27, y: 0, width: 9, height: 24, fill: "#D80621" },
      {
        tag: "polygon",
        points:
          "18,5 19.3,8.4 21.8,7.6 20.8,10.5 23.4,10.8 21.8,13 22.6,14.6 19.2,14.2 18.6,18.4 17.4,18.4 16.8,14.2 13.4,14.6 14.2,13 12.6,10.8 15.2,10.5 14.2,7.6 16.7,8.4",
        fill: "#D80621",
      },
    ],
  },
  {
    code: "VN",
    name: "Vietnamese",
    countryName: "Vietnam",
    nameTh: "เวียดนาม",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#DA251D" },
      {
        tag: "polygon",
        points:
          "18,5.6 19.6,10.3 24.6,10.3 20.5,13.2 22.1,18 18,15.1 13.9,18 15.5,13.2 11.4,10.3 16.4,10.3",
        fill: "#FFFF00",
      },
    ],
  },
  {
    code: "ID",
    name: "Indonesian",
    countryName: "Indonesia",
    nameTh: "อินโดนีเซีย",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 12, fill: "#CE1126" },
      { tag: "rect", x: 0, y: 12, width: 36, height: 12, fill: "#FFFFFF" },
    ],
  },
  {
    code: "MY",
    name: "Malaysian",
    countryName: "Malaysia",
    nameTh: "มาเลเซีย",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 0, width: 36, height: 1.72, fill: "#CC0001" },
      { tag: "rect", x: 0, y: 3.43, width: 36, height: 1.72, fill: "#CC0001" },
      { tag: "rect", x: 0, y: 6.86, width: 36, height: 1.72, fill: "#CC0001" },
      { tag: "rect", x: 0, y: 10.29, width: 36, height: 1.72, fill: "#CC0001" },
      { tag: "rect", x: 0, y: 13.71, width: 36, height: 1.72, fill: "#CC0001" },
      { tag: "rect", x: 0, y: 17.14, width: 36, height: 1.72, fill: "#CC0001" },
      { tag: "rect", x: 0, y: 20.57, width: 36, height: 1.72, fill: "#CC0001" },
      { tag: "rect", x: 0, y: 0, width: 18, height: 13.71, fill: "#010066" },
      { tag: "circle", cx: 7.4, cy: 6.85, r: 4.1, fill: "#FFCC00" },
      { tag: "circle", cx: 8.8, cy: 6.85, r: 3.4, fill: "#010066" },
      { tag: "circle", cx: 11.7, cy: 6.85, r: 2.1, fill: "#FFCC00" },
    ],
  },
  {
    code: "IN",
    name: "Indian",
    countryName: "India",
    nameTh: "อินเดีย",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 8, fill: "#FF9933" },
      { tag: "rect", x: 0, y: 8, width: 36, height: 8, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 16, width: 36, height: 8, fill: "#138808" },
      {
        tag: "circle",
        cx: 18,
        cy: 12,
        r: 2.8,
        fill: "none",
        stroke: "#000080",
        strokeWidth: 0.75,
      },
      { tag: "circle", cx: 18, cy: 12, r: 0.65, fill: "#000080" },
    ],
  },
  {
    code: "BR",
    name: "Brazilian",
    countryName: "Brazil",
    nameTh: "บราซิล",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#009C3B" },
      { tag: "polygon", points: "18,2.6 32.5,12 18,21.4 3.5,12", fill: "#FFDF00" },
      { tag: "circle", cx: 18, cy: 12, r: 4.9, fill: "#002776" },
      {
        tag: "path",
        d: "M13.3 11.1 Q18 10 22.8 12.9",
        fill: "none",
        stroke: "#FFFFFF",
        strokeWidth: 1.15,
      },
    ],
  },
  {
    code: "MX",
    name: "Mexican",
    countryName: "Mexico",
    nameTh: "เม็กซิโก",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 12, height: 24, fill: "#006847" },
      { tag: "rect", x: 12, y: 0, width: 12, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 24, y: 0, width: 12, height: 24, fill: "#CE1126" },
      { tag: "circle", cx: 18, cy: 11.7, r: 2.3, fill: "#8C5828" },
      {
        tag: "path",
        d: "M15.4 13.2 Q18 15.6 20.6 13.2",
        fill: "none",
        stroke: "#006847",
        strokeWidth: 1,
      },
    ],
  },
  {
    code: "NL",
    name: "Dutch",
    countryName: "Netherlands",
    nameTh: "ดัตช์",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 8, fill: "#AE1C28" },
      { tag: "rect", x: 0, y: 8, width: 36, height: 8, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 16, width: 36, height: 8, fill: "#21468B" },
    ],
  },
  {
    code: "SE",
    name: "Swedish",
    countryName: "Sweden",
    nameTh: "สวีเดน",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#006AA7" },
      { tag: "rect", x: 10.5, y: 0, width: 4.5, height: 24, fill: "#FECC02" },
      { tag: "rect", x: 0, y: 9.75, width: 36, height: 4.5, fill: "#FECC02" },
    ],
  },
  {
    code: "NZ",
    name: "New Zealand",
    countryName: "New Zealand",
    nameTh: "นิวซีแลนด์",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#012169" },
      ...miniUnionJack(18, 12),
      { tag: "circle", cx: 27, cy: 5.5, r: 1.35, fill: "#CC142B", stroke: "#FFFFFF", strokeWidth: 0.5 },
      { tag: "circle", cx: 23.6, cy: 10.8, r: 1.25, fill: "#CC142B", stroke: "#FFFFFF", strokeWidth: 0.5 },
      { tag: "circle", cx: 30.4, cy: 9.8, r: 1.2, fill: "#CC142B", stroke: "#FFFFFF", strokeWidth: 0.5 },
      { tag: "circle", cx: 27, cy: 18.2, r: 1.45, fill: "#CC142B", stroke: "#FFFFFF", strokeWidth: 0.5 },
    ],
  },
  {
    code: "PH",
    name: "Philippine",
    countryName: "Philippines",
    nameTh: "ฟิลิปปินส์",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 12, fill: "#0038A8" },
      { tag: "rect", x: 0, y: 12, width: 36, height: 12, fill: "#CE1126" },
      { tag: "polygon", points: "0,0 15.5,12 0,24", fill: "#FFFFFF" },
      { tag: "circle", cx: 5.5, cy: 12, r: 2.3, fill: "#FCD116" },
      { tag: "circle", cx: 2.4, cy: 4.5, r: 0.8, fill: "#FCD116" },
      { tag: "circle", cx: 2.4, cy: 19.5, r: 0.8, fill: "#FCD116" },
      { tag: "circle", cx: 11.4, cy: 12, r: 0.8, fill: "#FCD116" },
    ],
  },
] as const;

export const DEFAULT_NATIONALITY = NATIONALITIES[0];

export function getNationalityByNameOrCode(
  value: string | null | undefined,
): NationalityOption {
  const normalized = (value ?? "").trim().toLowerCase();
  if (!normalized) return DEFAULT_NATIONALITY;
  return (
    NATIONALITIES.find(
      (n) =>
        n.name.toLowerCase() === normalized ||
        n.code.toLowerCase() === normalized ||
        n.countryName.toLowerCase() === normalized ||
        n.nameTh === value?.trim(),
    ) ?? DEFAULT_NATIONALITY
  );
}

export function getNationalityLabel(
  option: NationalityOption,
  locale?: string,
): string {
  return locale === "th" ? option.nameTh : option.name;
}

export function formatDefaultPassportNo(userId: string): string {
  return `PS-2026-${userId.slice(0, 4).toUpperCase()}`;
}

export interface ProfilePassportData {
  id: string;
  display_name: string;
  avatar_url: string;
  bio: string;
  custom_traveler_id: string;
  date_of_birth: string;
  nationality: string;
  gender: GenderOption;
  travel_interests: string[];
  other_interests: string;
  created_at?: string;
}

export interface RawProfileRow {
  id: string;
  display_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  custom_traveler_id?: string | null;
  date_of_birth?: string | null;
  nationality?: string | null;
  gender?: string | null;
  travel_interests?: string[] | null;
  other_interests?: string | null;
  created_at?: string | null;
}

export function normalizeProfilePassport(
  row: RawProfileRow,
): ProfilePassportData {
  const nat = getNationalityByNameOrCode(row.nationality);
  return {
    id: row.id,
    display_name: row.display_name ?? "",
    avatar_url: row.avatar_url ?? "",
    bio: row.bio ?? "",
    custom_traveler_id: row.custom_traveler_id ?? "",
    date_of_birth: row.date_of_birth ?? "",
    nationality: row.nationality?.trim() ? nat.name : DEFAULT_NATIONALITY.name,
    gender: normalizeGender(row.gender),
    travel_interests: Array.isArray(row.travel_interests)
      ? row.travel_interests.filter((x): x is string => typeof x === "string")
      : [],
    other_interests: row.other_interests ?? "",
    created_at: row.created_at ?? undefined,
  };
}

export const FULL_PROFILE_COLUMNS =
  "id, display_name, avatar_url, bio, custom_traveler_id, date_of_birth, nationality, gender, travel_interests, other_interests, created_at";

export const LEGACY_PROFILE_COLUMNS =
  "id, display_name, avatar_url, bio, created_at";

export function isMissingProfileColumnError(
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

/**
 * Fetch a traveler's profile passport with automatic graceful fallback to the
 * original 5 columns if the Supabase instance has not yet executed the passport
 * migration.
 */
export async function fetchProfilePassport(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<{
  profile: ProfilePassportData | null;
  usedLegacySchema: boolean;
  error: string | null;
}> {
  let usedLegacySchema = false;
  let res = await supabase
    .from("profiles")
    .select(FULL_PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (res.error && isMissingProfileColumnError(res.error)) {
    usedLegacySchema = true;
    const legacyRes = await supabase
      .from("profiles")
      .select(LEGACY_PROFILE_COLUMNS)
      .eq("id", userId)
      .maybeSingle();
    res = legacyRes as unknown as typeof res;
  }

  if (res.error) {
    return {
      profile: null,
      usedLegacySchema,
      error: res.error.message,
    };
  }

  if (!res.data) {
    return { profile: null, usedLegacySchema, error: null };
  }

  return {
    profile: normalizeProfilePassport(res.data as unknown as RawProfileRow),
    usedLegacySchema,
    error: null,
  };
}

export interface ProfilePassportExtendedFields {
  custom_traveler_id: string;
  date_of_birth: string;
  nationality: string;
  gender: GenderOption;
  travel_interests: string[];
  other_interests: string;
}

interface StoredLocalPassportRecord {
  savedWithLegacySchema: boolean;
  updatedAt: number;
  fields: ProfilePassportExtendedFields;
}

const PASSPORT_LOCAL_STORAGE_PREFIX = "pinsnap_passport_ext_v1_";

function localStorageKey(userId: string): string {
  return `${PASSPORT_LOCAL_STORAGE_PREFIX}${userId}`;
}

export function readLocalPassportExtras(
  userId: string,
): ProfilePassportExtendedFields | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.localStorage.getItem(localStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocalPassportRecord>;
    if (!parsed || !parsed.fields) return null;
    const f = parsed.fields;
    return {
      custom_traveler_id: typeof f.custom_traveler_id === "string" ? f.custom_traveler_id : "",
      date_of_birth: typeof f.date_of_birth === "string" ? f.date_of_birth : "",
      nationality:
        typeof f.nationality === "string" && f.nationality.trim()
          ? getNationalityByNameOrCode(f.nationality).name
          : DEFAULT_NATIONALITY.name,
      gender: normalizeGender(f.gender),
      travel_interests: Array.isArray(f.travel_interests)
        ? f.travel_interests.filter((x): x is string => typeof x === "string")
        : [],
      other_interests: typeof f.other_interests === "string" ? f.other_interests : "",
    };
  } catch {
    return null;
  }
}

export function writeLocalPassportExtras(
  userId: string,
  fields: ProfilePassportExtendedFields,
): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    const record: StoredLocalPassportRecord = {
      savedWithLegacySchema: true,
      updatedAt: Date.now(),
      fields,
    };
    window.localStorage.setItem(localStorageKey(userId), JSON.stringify(record));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function clearLocalPassportExtras(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(localStorageKey(userId));
  } catch {
    // Ignore
  }
}

/**
 * Merge DB profile with localStorage fallback extras when the DB instance
 * hasn't migrated the extended columns yet.
 */
export function mergeProfileWithLocalExtras(
  profile: ProfilePassportData,
): ProfilePassportData {
  const local = readLocalPassportExtras(profile.id);
  if (!local) return profile;

  const dbHasExtendedData = Boolean(
    profile.custom_traveler_id ||
      profile.date_of_birth ||
      profile.other_interests ||
      profile.travel_interests.length > 0 ||
      profile.nationality !== DEFAULT_NATIONALITY.name ||
      profile.gender !== "men",
  );

  if (dbHasExtendedData) {
    return profile;
  }

  return {
    ...profile,
    ...local,
  };
}

export interface SaveProfilePassportInput {
  display_name: string;
  avatar_url: string;
  bio?: string;
  custom_traveler_id?: string;
  date_of_birth?: string;
  nationality?: string;
  gender?: GenderOption;
  travel_interests?: string[];
  other_interests?: string;
}

export interface SaveProfilePassportResult {
  ok: boolean;
  profile: ProfilePassportData | null;
  usedLegacySchema: boolean;
  error: string | null;
}

/**
 * Upsert a user's profile passport to Supabase. If the remote DB hasn't run
 * the new passport columns migration yet, gracefully falls back to saving the
 * core profile columns (`display_name`, `avatar_url`, `bio`) in Supabase and
 * storing the extended passport fields in localStorage keyed by user id.
 */
export async function saveProfilePassport(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: SaveProfilePassportInput,
): Promise<SaveProfilePassportResult> {
  const gender = normalizeGender(input.gender);
  const nationality = getNationalityByNameOrCode(input.nationality).name;
  const travelInterests = Array.isArray(input.travel_interests)
    ? Array.from(new Set(input.travel_interests.filter(Boolean)))
    : [];

  const basePayload = {
    id: userId,
    display_name: input.display_name.trim(),
    avatar_url: input.avatar_url.trim(),
    bio: (input.bio ?? "").trim(),
  };

  const extendedFields: ProfilePassportExtendedFields = {
    custom_traveler_id: (input.custom_traveler_id ?? "").trim(),
    date_of_birth: (input.date_of_birth ?? "").trim(),
    nationality,
    gender,
    travel_interests: travelInterests,
    other_interests: (input.other_interests ?? "").trim(),
  };

  const fullPayload = {
    ...basePayload,
    ...extendedFields,
  };

  const fullRes = await supabase
    .from("profiles")
    .upsert(fullPayload, { onConflict: "id" });

  if (!fullRes.error) {
    clearLocalPassportExtras(userId);
    return {
      ok: true,
      profile: normalizeProfilePassport(fullPayload),
      usedLegacySchema: false,
      error: null,
    };
  }

  if (isMissingProfileColumnError(fullRes.error)) {
    const legacyRes = await supabase
      .from("profiles")
      .upsert(basePayload, { onConflict: "id" });

    if (legacyRes.error) {
      return {
        ok: false,
        profile: null,
        usedLegacySchema: true,
        error: legacyRes.error.message,
      };
    }

    writeLocalPassportExtras(userId, extendedFields);
    return {
      ok: true,
      profile: normalizeProfilePassport(fullPayload),
      usedLegacySchema: true,
      error: null,
    };
  }

  return {
    ok: false,
    profile: null,
    usedLegacySchema: false,
    error: fullRes.error.message,
  };
}
