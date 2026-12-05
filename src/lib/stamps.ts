import type { MapPin } from "@/lib/pin";
import type { JoinMePost } from "@/lib/joinMe";

export interface PassportStamp {
  id: string;
  code: string;
  titleEn: string;
  titleTh: string;
  descriptionEn: string;
  descriptionTh: string;
  icon: string;
  tone: "terracotta" | "navy" | "verde" | "gold";
  shape: "rect" | "circle" | "hex" | "pill";
  unlocked: boolean;
  earnedDate?: string;
  progressText?: string;
}

function fmtEarnedDate(iso?: string): string {
  if (!iso) return "2026";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const day = String(d.getDate()).padStart(2, "0");
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * Derive collectible Passport Stamps from a traveler's real pins, hidden gems,
 * visited countries/cities, and Join Me posts.
 */
export function computePassportStamps(
  pins: MapPin[],
  joinMePosts: JoinMePost[] = [],
): PassportStamp[] {
  const sortedPins = [...pins].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const hiddenGems = sortedPins.filter((p) => p.is_hidden_gem);
  const countries = new Set(
    sortedPins.map((p) => p.country.trim().toLowerCase()).filter(Boolean),
  );
  const cities = new Set(
    sortedPins.map((p) => p.city.trim().toLowerCase()).filter(Boolean),
  );
  const latestCity = pins[0]?.city?.trim() || "ORIGIN";

  return [
    {
      id: "first-pin",
      code: latestCity.slice(0, 10).toUpperCase(),
      titleEn: "First Field Entry",
      titleTh: "หมุดแรกในสมุดบันทึก",
      descriptionEn: "Logged your very first photo memory on the field map.",
      descriptionTh: "ปักหมุดความทรงจำแรกของคุณบนแผนที่เรียบร้อยแล้ว",
      icon: "📌",
      tone: "terracotta",
      shape: "rect",
      unlocked: sortedPins.length >= 1,
      earnedDate: sortedPins[0] ? fmtEarnedDate(sortedPins[0].visited_at || sortedPins[0].created_at) : undefined,
      progressText: `${Math.min(sortedPins.length, 1)} / 1 PIN`,
    },
    {
      id: "hidden-gem-hunter",
      code: "GEM",
      titleEn: "Hidden Gem Hunter",
      titleTh: "นักล่าพิกัดลับ",
      descriptionEn: "Shared a member-only Hidden Gem with insider tips.",
      descriptionTh: "แบ่งปันพิกัดลับพร้อมทิปส์สำหรับสมาชิก",
      icon: "💎",
      tone: "gold",
      shape: "circle",
      unlocked: hiddenGems.length >= 1,
      earnedDate: hiddenGems[0] ? fmtEarnedDate(hiddenGems[0].created_at) : undefined,
      progressText: `${Math.min(hiddenGems.length, 1)} / 1 GEM`,
    },
    {
      id: "join-me-host",
      code: "JOIN ME",
      titleEn: "Trip Companion Host",
      titleTh: "หัวหน้าทริปชวนเที่ยว",
      descriptionEn: "Posted a Join Me dispatch inviting fellow travelers.",
      descriptionTh: "เปิดกระทู้ Join Me ชวนเพื่อนร่วมเดินทาง",
      icon: "🤝",
      tone: "verde",
      shape: "hex",
      unlocked: joinMePosts.length >= 1,
      earnedDate: joinMePosts[0] ? fmtEarnedDate(joinMePosts[0].created_at) : undefined,
      progressText: `${Math.min(joinMePosts.length, 1)} / 1 POST`,
    },
    {
      id: "city-hopper",
      code: "CITIES",
      titleEn: "City Hopper",
      titleTh: "นักสำรวจหลายเมือง",
      descriptionEn: "Pinned memories across 3 different cities.",
      descriptionTh: "ปักหมุดความทรงจำครบ 3 เมืองที่แตกต่างกัน",
      icon: "🧭",
      tone: "navy",
      shape: "pill",
      unlocked: cities.size >= 3,
      earnedDate: cities.size >= 3 && sortedPins[2] ? fmtEarnedDate(sortedPins[2].created_at) : undefined,
      progressText: `${Math.min(cities.size, 3)} / 3 CITIES`,
    },
    {
      id: "border-crosser",
      code: "BORDER",
      titleEn: "Border Crosser",
      titleTh: "นักเดินทางข้ามพรมแดน",
      descriptionEn: "Collected passport pins across 2 or more countries.",
      descriptionTh: "สะสมหมุดเดินทางครบตั้งแต่ 2 ประเทศขึ้นไป",
      icon: "✈️",
      tone: "navy",
      shape: "circle",
      unlocked: countries.size >= 2,
      earnedDate: countries.size >= 2 ? fmtEarnedDate(sortedPins[sortedPins.length - 1]?.created_at) : undefined,
      progressText: `${Math.min(countries.size, 2)} / 2 COUNTRIES`,
    },
    {
      id: "gem-curator",
      code: "SECRET",
      titleEn: "Secret Spot Curator",
      titleTh: "ภัณฑารักษ์พิกัดลับ",
      descriptionEn: "Curated 3 member-only Hidden Gems for the community.",
      descriptionTh: "แบ่งปันพิกัดลับให้ชุมชนครบ 3 แห่ง",
      icon: "✦",
      tone: "terracotta",
      shape: "circle",
      unlocked: hiddenGems.length >= 3,
      earnedDate: hiddenGems[2] ? fmtEarnedDate(hiddenGems[2].created_at) : undefined,
      progressText: `${Math.min(hiddenGems.length, 3)} / 3 GEMS`,
    },
  ];
}
