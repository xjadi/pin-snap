"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { formatGemTip, GEM_TIP_PRESETS } from "@/lib/pin";

export function GemIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3h12l4 6-10 13L2 9Z" />
      <path d="M11 3 8 9l4 13 4-13-3-6" />
      <path d="M2 9h20" />
    </svg>
  );
}

export function GemTipsSelector({
  isHiddenGem,
  onToggleHiddenGem,
  gemTips,
  onChangeGemTips,
  locale = "en",
}: {
  isHiddenGem: boolean;
  onToggleHiddenGem: (next: boolean) => void;
  gemTips: string[];
  onChangeGemTips: (next: string[]) => void;
  locale?: string;
}) {
  const t = useTranslations("HiddenGem");
  const [customTip, setCustomTip] = useState("");

  function togglePreset(id: string) {
    if (gemTips.includes(id)) {
      onChangeGemTips(gemTips.filter((x) => x !== id));
    } else {
      onChangeGemTips([...gemTips, id]);
    }
  }

  function addCustomTip() {
    const clean = customTip.trim();
    if (!clean) return;
    if (!gemTips.includes(clean)) {
      onChangeGemTips([...gemTips, clean]);
    }
    setCustomTip("");
  }

  const presetIds = new Set(GEM_TIP_PRESETS.map((p) => p.id));
  const customTips = gemTips.filter((tip) => !presetIds.has(tip));

  return (
    <div
      className={`rounded-xl border transition ${
        isHiddenGem
          ? "border-sun/65 bg-sun/8 p-4"
          : "border-border bg-surface-2/50 p-3.5"
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-sun/20 text-sun">
              <GemIcon className="h-3.5 w-3.5" />
            </span>
            <span className="font-display text-sm font-bold text-ink">
              {t("toggleTitle")}
            </span>
            <span className="font-typewriter rounded border border-sun/50 bg-sun/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-sun">
              {t("membersOnlyBadge")}
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">{t("toggleHint")}</p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isHiddenGem}
          onClick={() => onToggleHiddenGem(!isHiddenGem)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
            isHiddenGem
              ? "border-sun bg-sun"
              : "border-border bg-kraft"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
              isHiddenGem ? "translate-x-5" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      {isHiddenGem && (
        <div className="mt-4 space-y-3 border-t border-dashed border-sun/35 pt-3.5">
          <p className="font-typewriter text-[11px] font-bold uppercase tracking-wider text-ink">
            ✦ {t("tipsLabel")}
          </p>

          <div className="flex flex-wrap gap-2">
            {GEM_TIP_PRESETS.map((preset) => {
              const selected = gemTips.includes(preset.id);
              const label = locale === "th" ? preset.labelTh : preset.labelEn;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => togglePreset(preset.id)}
                  aria-pressed={selected}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    selected
                      ? "border-sun bg-sun text-white shadow-xs"
                      : "border-border bg-surface text-ink hover:border-sun/60"
                  }`}
                >
                  <span aria-hidden>{preset.icon}</span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Custom tips */}
          {customTips.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {customTips.map((tip) => {
                const { icon, label } = formatGemTip(tip, locale);
                return (
                  <span
                    key={tip}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sun/60 bg-sun/15 px-2.5 py-0.5 text-xs font-semibold text-ink"
                  >
                    <span>
                      {icon} {label}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeGemTips(gemTips.filter((x) => x !== tip))
                      }
                      aria-label={`Remove ${label}`}
                      className="text-ink-muted hover:text-danger"
                    >
                      ✕
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          {/* Add custom know-before-you-go tag */}
          <div className="flex gap-2">
            <input
              type="text"
              value={customTip}
              onChange={(e) => setCustomTip(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomTip();
                }
              }}
              placeholder={t("customTipPlaceholder")}
              className="flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-ink outline-none focus:border-sun focus:ring-2 focus:ring-sun/20"
            />
            <button
              type="button"
              onClick={addCustomTip}
              className="font-typewriter rounded-lg border border-sun bg-surface px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-sun transition hover:bg-sun hover:text-white"
            >
              + {t("addTip")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
