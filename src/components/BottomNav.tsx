"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { JoinMeIcon } from "@/components/JoinMeIcon";

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations("Nav");

  const isHome = pathname === "/";
  const isJoinMe = pathname.startsWith("/join-me");
  const isAdd = pathname.startsWith("/add");
  const isInbox = pathname.startsWith("/inbox") || pathname.startsWith("/stamps");
  const isProfile = pathname.startsWith("/profile") || pathname.startsWith("/settings");

  const itemClass = (active: boolean) =>
    `relative flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[11px] font-medium transition ${
      active ? "text-magenta font-semibold" : "text-ink-muted hover:text-ink"
    }`;

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface-2/95 backdrop-blur-md"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-5 items-center px-2 pb-[env(safe-area-inset-bottom)]">
        <Link href="/" className={itemClass(isHome)}>
          {isHome && (
            <span
              aria-hidden
              className="absolute top-0 h-0.5 w-6 rounded-full bg-magenta"
            />
          )}
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill={isHome ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 10.5L12 3l9 7.5" />
            <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5" />
          </svg>
          <span>{t("home")}</span>
        </Link>

        <Link href="/join-me" className={itemClass(isJoinMe)}>
          {isJoinMe && (
            <span
              aria-hidden
              className="absolute top-0 h-0.5 w-6 rounded-full bg-verde"
            />
          )}
          <JoinMeIcon className={`h-5 w-5 ${isJoinMe ? "text-verde" : ""}`} />
          <span className={isJoinMe ? "text-verde" : ""}>{t("joinMe")}</span>
        </Link>

        <div className="flex flex-col items-center justify-center">
          <Link
            href="/add"
            className={`-mt-5 flex h-12 w-12 items-center justify-center rounded-full border-4 border-paper bg-magenta text-white shadow-md transition hover:scale-105 hover:opacity-95 ${
              isAdd ? "ring-2 ring-magenta/40" : ""
            }`}
            aria-label={t("newPin")}
          >
            <svg
              className="h-6 w-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </Link>
          <span
            className={`mt-0.5 pb-1 text-[11px] font-medium ${
              isAdd ? "text-magenta font-semibold" : "text-ink-muted"
            }`}
          >
            {t("newPin")}
          </span>
        </div>

        <Link href="/inbox" className={itemClass(isInbox)}>
          {isInbox && (
            <span
              aria-hidden
              className="absolute top-0 h-0.5 w-6 rounded-full bg-magenta"
            />
          )}
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect width="20" height="16" x="2" y="4" rx="2" />
            <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
          </svg>
          <span>{t("inbox")}</span>
        </Link>

        <Link href="/profile" className={itemClass(isProfile)}>
          {isProfile && (
            <span
              aria-hidden
              className="absolute top-0 h-0.5 w-6 rounded-full bg-magenta"
            />
          )}
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9.5" />
            <circle cx="12" cy="9.5" r="3" />
            <path d="M6.8 18.6a6 6 0 0 1 10.4 0" />
          </svg>
          <span>{t("profile")}</span>
        </Link>
      </div>
    </nav>
  );
}
