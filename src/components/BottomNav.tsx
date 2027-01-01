"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { createClient } from "@/lib/supabase/client";
import {
  fetchUnreadDirectMessageCount,
  INBOX_UNREAD_EVENT,
  subscribeLocalDirectMessages,
} from "@/lib/inboxData";
import {
  AccountCircleNavIcon,
  AddIcon,
  GroupNavIcon,
  HomeNavIcon,
  MailNavIcon,
} from "@/components/FieldIcons";

export function BottomNav() {
  const pathname = usePathname();
  const t = useTranslations("Nav");
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const supabase = useMemo(() => createClient(), []);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!userId) return;

    let cancelled = false;
    const refresh = () => {
      void fetchUnreadDirectMessageCount(supabase, userId).then((count) => {
        if (!cancelled) setUnreadCount(count);
      });
    };

    refresh();

    const channel = supabase
      .channel(`inbox-badge:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "direct_messages",
          filter: `recipient_id=eq.${userId}`,
        },
        refresh,
      )
      .subscribe();

    const handleCustom = () => refresh();
    window.addEventListener(INBOX_UNREAD_EVENT, handleCustom);
    const unsubscribeLocal = subscribeLocalDirectMessages(refresh);

    return () => {
      cancelled = true;
      window.removeEventListener(INBOX_UNREAD_EVENT, handleCustom);
      unsubscribeLocal();
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId, pathname]);

  const badgeCount = userId ? unreadCount : 0;
  const badgeLabel = badgeCount > 99 ? "99+" : String(badgeCount);

  const isHome = pathname === "/";
  const isPinners =
    pathname.startsWith("/pinners") || pathname.startsWith("/users");
  const isAdd = pathname.startsWith("/add");
  const isInbox = pathname.startsWith("/inbox") || pathname.startsWith("/stamps");
  const isProfile =
    pathname.startsWith("/profile") || pathname.startsWith("/settings");

  const itemClass = (active: boolean) =>
    `flex flex-col items-center justify-center gap-0.5 rounded-[4px] py-gutter-xs transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
      active ? "text-primary" : "text-on-surface hover:text-primary"
    }`;

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-outline bg-surface-container px-gutter-md py-gutter-sm pb-[max(8px,env(safe-area-inset-bottom))]"
    >
      <div className="relative mx-auto grid max-w-3xl grid-cols-5 items-center">
        {/* Home */}
        <Link
          href="/"
          aria-current={isHome ? "page" : undefined}
          className={itemClass(isHome)}
        >
          {isHome && (
            <span
              className="mb-0.5 h-0.5 w-8 rounded-full bg-primary"
              aria-hidden="true"
            />
          )}
          <HomeNavIcon filled={isHome} className="h-[22px] w-[22px]" />
          <span className="font-body text-body-sm">{t("home")}</span>
        </Link>

        {/* Pinners Directory */}
        <Link
          href="/pinners"
          aria-current={isPinners ? "page" : undefined}
          className={itemClass(isPinners)}
        >
          {isPinners && (
            <span
              className="mb-0.5 h-0.5 w-8 rounded-full bg-primary"
              aria-hidden="true"
            />
          )}
          <GroupNavIcon filled={isPinners} className="h-[22px] w-[22px]" />
          <span className="font-body text-body-sm">{t("pinners")}</span>
        </Link>

        {/* Center Floating Circular "+" New Pin Button */}
        <div className="relative flex flex-col items-center justify-end pt-gutter-md">
          <Link
            href="/add"
            aria-label={t("newPin")}
            aria-current={isAdd ? "page" : undefined}
            className="absolute -top-8 flex h-12 w-12 items-center justify-center rounded-full border-4 border-surface-page bg-primary text-on-primary shadow-md transition-opacity duration-[120ms] hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <AddIcon className="h-[22px] w-[22px]" />
          </Link>
          <span
            className={`font-body text-body-sm ${
              isAdd ? "font-semibold text-primary" : "text-on-surface"
            }`}
          >
            {t("newPin")}
          </span>
        </div>

        {/* Inbox */}
        <Link
          href="/inbox"
          aria-current={isInbox ? "page" : undefined}
          aria-label={
            badgeCount > 0
              ? t("inboxUnreadLabel", { count: badgeCount })
              : t("inbox")
          }
          className={itemClass(isInbox)}
        >
          {isInbox && (
            <span
              className="mb-0.5 h-0.5 w-8 rounded-full bg-primary"
              aria-hidden="true"
            />
          )}
          <span className="relative inline-flex items-center justify-center">
            <MailNavIcon filled={isInbox} className="h-[22px] w-[22px]" />
            {badgeCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -right-2.5 -top-1.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-primary px-1 font-label text-[10px] font-bold leading-none text-on-primary ring-2 ring-surface-container tabular-nums"
              >
                {badgeLabel}
              </span>
            )}
          </span>
          <span className="font-body text-body-sm">{t("inbox")}</span>
        </Link>

        {/* Profile */}
        <Link
          href="/profile"
          aria-current={isProfile ? "page" : undefined}
          className={itemClass(isProfile)}
        >
          {isProfile && (
            <span
              className="mb-0.5 h-0.5 w-8 rounded-full bg-primary"
              aria-hidden="true"
            />
          )}
          <AccountCircleNavIcon
            filled={isProfile}
            className="h-[22px] w-[22px]"
          />
          <span className="font-body text-body-sm">{t("profile")}</span>
        </Link>
      </div>
    </nav>
  );
}
