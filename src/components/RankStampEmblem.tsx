import type { TravelerRankTierId } from "@/lib/travelerRanks";
import {
  ExploreIcon,
  FoldedMapIcon,
  GlobeCrownIcon,
  PropellerPlaneIcon,
  PushPinIcon,
} from "@/components/FieldIcons";

export function RankIcon({
  tier,
  className = "h-4 w-4",
  filled = false,
}: {
  tier: TravelerRankTierId;
  className?: string;
  filled?: boolean;
}) {
  switch (tier) {
    case "rookie":
      return <PushPinIcon className={className} filled={filled} />;
    case "explorer":
      return <ExploreIcon className={className} />;
    case "pathfinder":
      return <FoldedMapIcon className={className} />;
    case "nomad":
      return <PropellerPlaneIcon className={className} />;
    case "cartographer":
      return <GlobeCrownIcon className={className} />;
  }
}

const EMBLEM_INK_COLOR_CLASS: Record<TravelerRankTierId, string> = {
  rookie: "text-[#8B6B4A] dark:text-[#D6B289]",
  explorer: "text-[#1E3A5F] dark:text-[#8EB3E6]",
  pathfinder: "text-[#1F5A3D] dark:text-[#6CC99B]",
  nomad: "text-[#9E2A1C] dark:text-[#EC7E6C]",
  cartographer: "text-[#B8860B] dark:text-[#F0C95C]",
};

export function RankCertificateEmblem({
  tier,
  className = "h-14 w-14",
}: {
  tier: TravelerRankTierId;
  className?: string;
}) {
  const colorClass = EMBLEM_INK_COLOR_CLASS[tier];

  if (tier === "rookie") {
    return (
      <svg
        className={`${colorClass} ${className}`}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        {/* Outer vintage circular postmark rings */}
        <circle
          cx="32"
          cy="32"
          r="29"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle
          cx="32"
          cy="32"
          r="24.5"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeDasharray="3 2.5"
        />
        {/* Cardinal archival dots */}
        <circle cx="32" cy="7.5" r="1.4" fill="currentColor" />
        <circle cx="32" cy="56.5" r="1.4" fill="currentColor" />
        <circle cx="7.5" cy="32" r="1.4" fill="currentColor" />
        <circle cx="56.5" cy="32" r="1.4" fill="currentColor" />
        {/* Ground coordinate target ring */}
        <ellipse
          cx="32"
          cy="47.5"
          rx="11"
          ry="3.2"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeDasharray="2.5 2"
        />
        {/* Single Pushpin center emblem */}
        <path
          d="M24.5 16.5H39.5V20H37V30.5L41 34.5V37.5H33.5V47.5H30.5V37.5H23V34.5L27 30.5V20H24.5V16.5Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line
          x1="27"
          y1="20"
          x2="37"
          y2="20"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <line
          x1="27"
          y1="30.5"
          x2="37"
          y2="30.5"
          stroke="currentColor"
          strokeWidth="1.4"
        />
      </svg>
    );
  }

  if (tier === "explorer") {
    return (
      <svg
        className={`${colorClass} ${className}`}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        {/* Octagonal expedition seal */}
        <polygon
          points="20,4 44,4 60,20 60,44 44,60 20,60 4,44 4,20"
          stroke="currentColor"
          strokeWidth="2"
        />
        <polygon
          points="22,8 42,8 56,22 56,42 42,56 22,56 8,42 8,22"
          stroke="currentColor"
          strokeWidth="1.15"
          strokeDasharray="3 2.5"
        />
        {/* Inner compass dial */}
        <circle
          cx="32"
          cy="32"
          r="17.5"
          stroke="currentColor"
          strokeWidth="1.8"
          fill="currentColor"
          fillOpacity="0.08"
        />
        {/* Cardinal ticks */}
        <path
          d="M32 11.5V15.5M32 48.5V52.5M11.5 32H15.5M48.5 32H52.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Secondary compass star points */}
        <path
          d="M32 18L34.5 29.5L46 32L34.5 34.5L32 46L29.5 34.5L18 32L29.5 29.5L32 18Z"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
          opacity="0.55"
        />
        {/* Bold compass needle pointing NE */}
        <polygon
          points="42.5,21.5 35.2,35.2 21.5,42.5 28.8,28.8"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <polygon points="42.5,21.5 35.2,35.2 28.8,28.8" fill="currentColor" />
        <circle cx="32" cy="32" r="2.2" fill="var(--surface-card, #FAF6EE)" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }

  if (tier === "pathfinder") {
    return (
      <svg
        className={`${colorClass} ${className}`}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        {/* Rectangular notched surveyor's frame */}
        <rect
          x="5"
          y="7"
          width="54"
          height="50"
          rx="4"
          stroke="currentColor"
          strokeWidth="2"
        />
        <rect
          x="9"
          y="11"
          width="46"
          height="42"
          rx="2"
          stroke="currentColor"
          strokeWidth="1.15"
          strokeDasharray="3 2.5"
        />
        {/* Top micro compass star */}
        <path
          d="M32 13.5L33.2 16.3L36 17.5L33.2 18.7L32 21.5L30.8 18.7L28 17.5L30.8 16.3L32 13.5Z"
          fill="currentColor"
        />
        {/* 3-panel folded trail map */}
        <polygon
          points="14,24 26,20.5 38,24 50,20.5 50,45.5 38,49 26,45.5 14,49"
          fill="currentColor"
          fillOpacity="0.1"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <line
          x1="26"
          y1="20.5"
          x2="26"
          y2="45.5"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <line
          x1="38"
          y1="24"
          x2="38"
          y2="49"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        {/* Winding dashed trail route */}
        <path
          d="M18.5 41.5C21.5 37.5 23.5 34 28.5 35C33 36 35 39 39.5 36C42.5 34 44 31 45.5 29"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeDasharray="2.5 2.5"
        />
        {/* Origin dot & destination marker */}
        <circle cx="18.5" cy="41.5" r="2.2" fill="currentColor" />
        <path
          d="M45.5 23.5C43.7 23.5 42.3 24.9 42.3 26.7C42.3 28.9 45.5 31.8 45.5 31.8C45.5 31.8 48.7 28.9 48.7 26.7C48.7 24.9 47.3 23.5 45.5 23.5Z"
          fill="currentColor"
        />
      </svg>
    );
  }

  if (tier === "nomad") {
    return (
      <svg
        className={`${colorClass} ${className}`}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        {/* Circular aviation postmark seal */}
        <circle
          cx="32"
          cy="32"
          r="29"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle
          cx="32"
          cy="32"
          r="24.5"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeDasharray="3 2.5"
        />
        {/* Left & right aviation stars */}
        <path
          d="M11.5 32L12.6 30.8L13.7 32L12.6 33.2L11.5 32Z"
          fill="currentColor"
        />
        <path
          d="M50.3 32L51.4 30.8L52.5 32L51.4 33.2L50.3 32Z"
          fill="currentColor"
        />
        {/* Horizon arc beneath aircraft */}
        <path
          d="M14 45.5C21 42.5 43 42.5 50 45.5"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M18.5 49.5C24.5 47.5 39.5 47.5 45.5 49.5"
          stroke="currentColor"
          strokeWidth="1.15"
          strokeLinecap="round"
          strokeDasharray="3 2"
        />
        {/* Vintage propeller airplane */}
        {/* Spinning propeller bar */}
        <line
          x1="24"
          y1="14"
          x2="40"
          y2="14"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <line
          x1="32"
          y1="14"
          x2="32"
          y2="19"
          stroke="currentColor"
          strokeWidth="2"
        />
        {/* Broad straight wings */}
        <path
          d="M13.5 26.5H50.5L48.5 32H15.5L13.5 26.5Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        {/* Fuselage */}
        <path
          d="M28.5 19H35.5L34 40.5H30L28.5 19Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        {/* Tailplane */}
        <path
          d="M24 40.5H40L38.8 44H25.2L24 40.5Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Grand Cartographer — Metallic Gold (#B8860B with #D4AF37 accents)
  return (
    <svg
      className={`${colorClass} ${className}`}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pinsnap-gold-sheen" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D4AF37" />
          <stop offset="50%" stopColor="#F4D77B" />
          <stop offset="100%" stopColor="#B8860B" />
        </linearGradient>
      </defs>
      {/* Octagonal grand crest */}
      <polygon
        points="20,3.5 44,3.5 60.5,20 60.5,44 44,60.5 20,60.5 3.5,44 3.5,20"
        stroke="currentColor"
        strokeWidth="2.1"
      />
      <polygon
        points="22,7.5 42,7.5 56.5,22 56.5,42 42,56.5 22,56.5 7.5,42 7.5,22"
        stroke="#D4AF37"
        strokeWidth="1.25"
        strokeDasharray="3 2"
      />
      {/* Corner stars */}
      <circle cx="13.5" cy="23.5" r="1.4" fill="#D4AF37" />
      <circle cx="50.5" cy="23.5" r="1.4" fill="#D4AF37" />
      <circle cx="13.5" cy="40.5" r="1.4" fill="#D4AF37" />
      <circle cx="50.5" cy="40.5" r="1.4" fill="#D4AF37" />
      {/* Royal Crown atop the globe */}
      <path
        d="M22.5 23.5L20.5 13.5L27.2 18L32 11.5L36.8 18L43.5 13.5L41.5 23.5H22.5Z"
        fill="url(#pinsnap-gold-sheen)"
        fillOpacity="0.45"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="11.5" r="1.6" fill="#D4AF37" />
      <circle cx="20.5" cy="13.5" r="1.3" fill="#D4AF37" />
      <circle cx="43.5" cy="13.5" r="1.3" fill="#D4AF37" />
      {/* Terrestrial Globe */}
      <circle
        cx="32"
        cy="39"
        r="14.2"
        fill="url(#pinsnap-gold-sheen)"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="2"
      />
      <line
        x1="18"
        y1="39"
        x2="46"
        y2="39"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M21 32.5C24.5 34 28.2 34.7 32 34.7C35.8 34.7 39.5 34 43 32.5"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M21 45.5C24.5 44 28.2 43.3 32 43.3C35.8 43.3 39.5 44 43 45.5"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M32 24.8C27.2 29.3 27.2 48.7 32 53.2"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M32 24.8C36.8 29.3 36.8 48.7 32 53.2"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}
