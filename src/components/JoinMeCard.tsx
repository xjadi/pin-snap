"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { countryFlag } from "@/lib/pin";
import {
  calculateCostPerPerson,
  calculateSpotsFilled,
  calculateSpotsRemaining,
  formatBillStyle,
  formatCategory,
  formatCostTag,
  formatCurrencyAmount,
  formatMeetupVibe,
  formatScheduleRange,
  formatWelcomeTag,
  isPostFull,
  type JoinMePost,
} from "@/lib/joinMe";
import { JoinMeIcon } from "@/components/JoinMeIcon";

export function JoinMeCard({
  post,
  locale = "en",
  onClick,
  onJoinClick,
  currentUserId,
}: {
  post: JoinMePost;
  locale?: string;
  onClick?: () => void;
  onJoinClick?: (post: JoinMePost) => void;
  currentUserId?: string | null;
}) {
  const t = useTranslations("JoinMe");
  const isShareCost = post.post_type === "share_cost";
  const location = [post.city, post.country].filter(Boolean).join(", ");
  const schedule = formatScheduleRange(post.start_date, post.end_date, locale);
  const full = isPostFull(post);
  const isOpen = post.status === "open" && !full;
  const isHost = Boolean(currentUserId && currentUserId === post.owner_id);

  const perPerson = isShareCost
    ? calculateCostPerPerson(post.total_cost, post.max_spots)
    : null;
  const spotsFilled = calculateSpotsFilled(post);
  const spotsLeft = calculateSpotsRemaining(post);
  const fillPct =
    post.max_spots && post.max_spots > 0
      ? Math.min(100, Math.round((spotsFilled / post.max_spots) * 100))
      : null;

  const categoryInfo =
    isShareCost && post.category ? formatCategory(post.category, locale) : null;
  const vibeInfo =
    !isShareCost && post.vibe ? formatMeetupVibe(post.vibe, locale) : null;
  const billInfo =
    !isShareCost && post.bill_style
      ? formatBillStyle(post.bill_style, locale)
      : null;

  const hasRoute = Boolean(post.meeting_point || post.destination);

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-xl border bg-surface shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
        isShareCost
          ? "border-border hover:border-magenta/60"
          : "border-border hover:border-verde/60"
      }`}
    >
      {/* Top Field Journal Border: Airmail stripes for active Share Cost, sage stripe for Meetup */}
      {isShareCost && isOpen ? (
        <div className="airmail-stripe shrink-0" aria-hidden />
      ) : (
        <div
          className={`h-1.5 w-full shrink-0 ${
            !isOpen ? "bg-ink-muted/40" : "bg-verde"
          }`}
          aria-hidden
        />
      )}

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {/* Top Row: Post Type + Category/Vibe Stamp + Live/Status Badge */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span
              className={`font-typewriter inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                isShareCost
                  ? "border-magenta/40 bg-magenta/10 text-magenta"
                  : "border-verde/40 bg-verde/10 text-verde"
              }`}
            >
              <span>{isShareCost ? "💳" : "🧭"}</span>
              <span>{isShareCost ? t("typeShareCost") : t("typeMeetup")}</span>
            </span>

            {categoryInfo && (
              <span className="inline-flex items-center gap-1 rounded border border-sun/60 bg-sun/18 px-2 py-0.5 text-[11px] font-semibold text-ink">
                <span aria-hidden>{categoryInfo.icon}</span>
                <span>{categoryInfo.label}</span>
              </span>
            )}

            {vibeInfo && (
              <span className="inline-flex items-center gap-1 rounded border border-verde/45 bg-verde/12 px-2 py-0.5 text-[11px] font-semibold text-ink">
                <span aria-hidden>{vibeInfo.icon}</span>
                <span>{vibeInfo.label}</span>
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {post.is_live_now && isOpen && (
              <span className="font-typewriter inline-flex items-center gap-1 rounded-full border border-emerald-600/35 bg-emerald-600/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                <span
                  aria-hidden
                  className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600 dark:bg-emerald-400"
                />
                {t("liveNowBadge")}
              </span>
            )}

            <span
              className={`rubber-stamp text-[10px] ${
                post.status === "closed" || full
                  ? "text-ink-muted"
                  : isShareCost
                    ? "text-magenta"
                    : "text-verde"
              }`}
            >
              <JoinMeIcon className="h-3 w-3" />
              {post.status === "closed"
                ? t("statusClosed")
                : full
                  ? t("fullBadge")
                  : t("statusOpen")}
            </span>
          </div>
        </div>

        {/* Title */}
        <h3 className="font-display mt-3 line-clamp-2 text-lg font-bold leading-snug text-ink">
          {onClick ? (
            <button
              type="button"
              onClick={onClick}
              className="text-left transition hover:text-magenta focus:outline-none focus-visible:underline"
            >
              {post.title}
            </button>
          ) : (
            <Link
              href={`/join-me/${post.id}`}
              className={`transition focus:outline-none focus-visible:underline ${
                isShareCost ? "hover:text-magenta" : "hover:text-verde"
              }`}
            >
              {post.title}
            </Link>
          )}
        </h3>

        {/* City Luggage Tag + Meeting Point / Route */}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="luggage-tag max-w-full truncate">
            {post.country && (
              <span aria-hidden>{countryFlag(post.country)}</span>
            )}
            <span className="truncate">{location || post.city}</span>
          </span>
        </div>

        {hasRoute && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-dashed border-border bg-surface-2/50 px-2.5 py-1.5 text-xs">
            {post.meeting_point && (
              <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-ink">
                <span aria-hidden className="text-magenta">
                  📍
                </span>
                <span className="truncate">{post.meeting_point}</span>
              </span>
            )}
            {post.meeting_point && post.destination && (
              <span aria-hidden className="text-ink-muted">
                →
              </span>
            )}
            {post.destination && (
              <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-navy">
                <span aria-hidden>🏁</span>
                <span className="truncate">{post.destination}</span>
              </span>
            )}
          </div>
        )}

        {/* Double-Bordered Smart Cost-Split Ledger Box (Share Cost) */}
        {isShareCost && (perPerson !== null || post.total_cost !== null || post.max_spots !== null) && (
          <div className="mt-3 rounded-lg border-[3px] border-double border-border bg-surface-2/85 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {perPerson !== null ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-verde/35 bg-verde/12 px-2.5 py-1 text-xs font-bold tabular-nums text-verde">
                  <span aria-hidden>💵</span>
                  <span>
                    {t("perPerson", {
                      amount: formatCurrencyAmount(
                        perPerson,
                        post.currency,
                        locale,
                      ),
                    })}
                  </span>
                </span>
              ) : post.total_cost !== null ? (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-verde/35 bg-verde/12 px-2.5 py-1 text-xs font-bold tabular-nums text-verde">
                  {t("totalEstCost", {
                    amount: formatCurrencyAmount(
                      post.total_cost,
                      post.currency,
                      locale,
                    ),
                  })}
                </span>
              ) : null}

              {perPerson !== null && post.total_cost !== null && (
                <span className="font-typewriter text-[11px] font-bold tabular-nums text-ink-muted">
                  {t("totalEstCost", {
                    amount: formatCurrencyAmount(
                      post.total_cost,
                      post.currency,
                      locale,
                    ),
                  })}
                </span>
              )}
            </div>

            {post.max_spots !== null && (
              <div className="mt-2.5">
                <div className="font-typewriter flex items-center justify-between text-[11px] font-bold">
                  <span className="text-ink">
                    {t("spotsFilled", {
                      filled: spotsFilled,
                      max: post.max_spots,
                    })}
                  </span>
                  <span
                    className={
                      spotsLeft === 0 ? "text-danger" : "text-magenta"
                    }
                  >
                    {spotsLeft === 0
                      ? t("fullBadge")
                      : spotsLeft !== null
                        ? t("spotsLeft", { count: spotsLeft })
                        : ""}
                  </span>
                </div>
                {fillPct !== null && (
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface">
                    <div
                      className={`h-full rounded-full transition-all ${
                        spotsLeft === 0 ? "bg-ink-muted" : "bg-magenta"
                      }`}
                      style={{ width: `${fillPct}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {post.cost_tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {post.cost_tags.slice(0, 3).map((tag) => {
                  const formatted = formatCostTag(tag, locale);
                  return (
                    <span
                      key={tag}
                      className="font-typewriter inline-flex items-center gap-1 rounded-full border border-verde/30 bg-surface px-2 py-0.5 text-[10px] font-bold uppercase text-verde"
                    >
                      <span aria-hidden>✓</span>
                      <span>{formatted.label}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Meetup Bill & Cap Strip */}
        {!isShareCost && (billInfo || post.max_spots !== null) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-verde/30 bg-verde/8 px-3 py-2 text-xs">
            {billInfo && (
              <span className="inline-flex items-center gap-1 font-semibold text-ink">
                <span aria-hidden>{billInfo.icon}</span>
                <span>{billInfo.label}</span>
              </span>
            )}
            {post.max_spots !== null && (
              <span className="font-typewriter ml-auto text-[11px] font-bold text-verde">
                {spotsLeft !== null && spotsLeft > 0
                  ? `${t("spotsFilled", { filled: spotsFilled, max: post.max_spots })} · ${t("spotsLeft", { count: spotsLeft })}`
                  : t("openToPeople", { count: post.max_spots })}
              </span>
            )}
          </div>
        )}

        {/* Schedule Box */}
        <div className="mt-2.5 rounded-lg border border-dashed border-border bg-surface-2/65 px-3 py-2">
          <p className="font-typewriter text-xs font-bold text-ink">
            📅 {schedule}
          </p>
          {post.schedule_note && (
            <p className="font-typewriter mt-0.5 line-clamp-1 text-[11px] text-ink-muted">
              🕒 {post.schedule_note}
            </p>
          )}
        </div>

        {/* Welcome / Safety Tags */}
        {post.welcome_tags.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {post.welcome_tags.slice(0, 3).map((tag) => {
              const formatted = formatWelcomeTag(tag, locale);
              return (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2/70 px-2 py-0.5 text-[10px] font-semibold text-ink-muted"
                >
                  <span aria-hidden>{formatted.icon}</span>
                  <span>{formatted.label}</span>
                </span>
              );
            })}
            {post.welcome_tags.length > 3 && (
              <span className="font-typewriter rounded-full border border-border bg-surface-2/70 px-2 py-0.5 text-[10px] font-bold text-ink-muted">
                +{post.welcome_tags.length - 3}
              </span>
            )}
          </div>
        )}

        {/* Details preview */}
        {post.details && (
          <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-ink-muted">
            {post.details}
          </p>
        )}

        {/* Footer: Host + Counters + Action Buttons */}
        <div className="mt-auto pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-border pt-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-2 text-xs">
                {post.owner_avatar_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={post.owner_avatar_url}
                    alt={post.owner_display_name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  "🙂"
                )}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-typewriter truncate text-xs font-bold text-ink">
                    {post.owner_display_name}
                  </span>
                  {isHost && (
                    <span className="font-typewriter rounded bg-navy/12 px-1.5 py-0.5 text-[9px] font-bold uppercase text-navy">
                      {t("badgeHost")}
                    </span>
                  )}
                </div>
                <span className="font-typewriter block text-[10px] text-ink-muted">
                  {post.instant_join
                    ? `⚡ ${t("instantJoinBadge")}`
                    : `🛡️ ${t("approvalRequiredBadge")}`}
                </span>
              </div>
            </div>

            <div className="font-typewriter flex items-center gap-1.5 text-[11px] font-bold">
              {post.joiner_count > 0 && (
                <span className="rounded bg-verde/15 px-2 py-0.5 text-verde">
                  🙋 {t("joinerCount", { count: post.joiner_count })}
                </span>
              )}
              <span className="rounded bg-surface-2 px-2 py-0.5 text-ink-muted">
                💬 {t("replyCount", { count: post.reply_count })}
              </span>
            </div>
          </div>

          {/* CTA Action Row */}
          <div className="mt-3 flex items-center gap-2">
            {onJoinClick && isOpen && !isHost && (
              <button
                type="button"
                onClick={() => onJoinClick(post)}
                className={`font-typewriter flex-1 rounded-lg px-3 py-2 text-center text-xs font-bold uppercase tracking-wider text-white shadow-xs transition hover:opacity-95 active:translate-y-px ${
                  isShareCost ? "bg-magenta" : "bg-verde"
                }`}
              >
                {isShareCost ? t("joinShareCostCta") : t("joinMeetupCta")}
              </button>
            )}

            {onClick ? (
              <button
                type="button"
                onClick={onClick}
                className={`font-typewriter rounded-lg border border-border bg-surface-2 px-3 py-2 text-center text-xs font-bold uppercase tracking-wider text-ink transition hover:border-ink/40 hover:bg-surface ${
                  onJoinClick && isOpen && !isHost ? "shrink-0" : "w-full"
                }`}
              >
                💬 {t("openGroupChat")}
              </button>
            ) : (
              <Link
                href={`/join-me/${post.id}`}
                className={`font-typewriter rounded-lg border border-border bg-surface-2 px-3 py-2 text-center text-xs font-bold uppercase tracking-wider text-ink transition hover:border-ink/40 hover:bg-surface ${
                  onJoinClick && isOpen && !isHost ? "shrink-0" : "w-full"
                }`}
              >
                💬 {t("openGroupChat")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
