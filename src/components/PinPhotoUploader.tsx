"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { MAX_PIN_PHOTOS } from "@/lib/pin";
import {
  importPhotoFromUrl,
  isManagedPhotoUrl,
  uploadPinPhoto,
  validatePhotoFile,
} from "@/lib/uploadPinPhoto";

export type PhotoDraftItem =
  | { id: string; kind: "existing"; url: string; preview: string }
  | { id: string; kind: "file"; file: File; preview: string }
  | { id: string; kind: "link"; url: string; preview: string };

let draftCounter = 0;
function nextDraftId(prefix: string): string {
  draftCounter += 1;
  return `${prefix}-${Date.now()}-${draftCounter}`;
}

export function createExistingPhotoDrafts(urls: string[]): PhotoDraftItem[] {
  return urls
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, MAX_PIN_PHOTOS)
    .map((url) => ({
      id: nextDraftId("existing"),
      kind: "existing",
      url,
      preview: url,
    }));
}

export function revokePhotoDrafts(items: PhotoDraftItem[]) {
  for (const item of items) {
    if (item.kind === "file") {
      URL.revokeObjectURL(item.preview);
    }
  }
}

export async function resolvePhotoDrafts(
  items: PhotoDraftItem[],
  opts?: {
    onProgress?: (info: { phase: "upload" | "import"; current: number; total: number }) => void;
  },
): Promise<string[]> {
  const result: string[] = [];
  const total = items.length;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (item.kind === "existing") {
      if (item.url) result.push(item.url);
      continue;
    }
    if (item.kind === "file") {
      opts?.onProgress?.({ phase: "upload", current: i + 1, total });
      const uploaded = await uploadPinPhoto(item.file);
      result.push(uploaded);
      continue;
    }
    // kind === "link"
    const clean = item.url.trim();
    if (!clean) continue;
    if (isManagedPhotoUrl(clean)) {
      result.push(clean);
    } else {
      opts?.onProgress?.({ phase: "import", current: i + 1, total });
      const imported = await importPhotoFromUrl(clean);
      result.push(imported);
    }
  }

  return result.slice(0, MAX_PIN_PHOTOS);
}

export function PinPhotoUploader({
  items,
  onChange,
  onError,
  disabled = false,
  compact = false,
}: {
  items: PhotoDraftItem[];
  onChange: React.Dispatch<React.SetStateAction<PhotoDraftItem[]>>;
  onError: (msg: string | null) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const t = useTranslations("Add");
  const [photoMode, setPhotoMode] = useState<"upload" | "link">("upload");
  const [linkInput, setLinkInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const remaining = MAX_PIN_PHOTOS - items.length;
  const coverItem = items[0] ?? null;

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    if (items.length >= MAX_PIN_PHOTOS) {
      onError(t("maxPhotosReached", { max: MAX_PIN_PHOTOS }));
      return;
    }

    const accepted: PhotoDraftItem[] = [];
    let firstError: string | null = null;

    for (const file of files) {
      if (items.length + accepted.length >= MAX_PIN_PHOTOS) {
        firstError = firstError ?? t("maxPhotosReached", { max: MAX_PIN_PHOTOS });
        break;
      }
      const v = validatePhotoFile(file);
      if (!v.ok) {
        firstError =
          v.reason === "size" ? t("photoTooLarge") : t("photoInvalidType");
        continue;
      }
      accepted.push({
        id: nextDraftId("file"),
        kind: "file",
        file,
        preview: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      onChange((prev) => [...prev, ...accepted].slice(0, MAX_PIN_PHOTOS));
    }
    onError(firstError);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleAddLink() {
    const clean = linkInput.trim();
    if (!clean) return;

    if (items.length >= MAX_PIN_PHOTOS) {
      onError(t("maxPhotosReached", { max: MAX_PIN_PHOTOS }));
      return;
    }

    if (!/^https?:\/\//i.test(clean)) {
      onError(t("invalidPhotoLink"));
      return;
    }

    const alreadyExists = items.some(
      (item) => (item.kind === "link" || item.kind === "existing") && item.url === clean,
    );
    if (alreadyExists) {
      onError(t("duplicatePhotoLink"));
      return;
    }

    onError(null);
    onChange((prev) => [
      ...prev,
      {
        id: nextDraftId("link"),
        kind: "link",
        url: clean,
        preview: clean,
      },
    ]);
    setLinkInput("");
  }

  function handleRemove(id: string) {
    onChange((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target && target.kind === "file") {
        URL.revokeObjectURL(target.preview);
      }
      return prev.filter((item) => item.id !== id);
    });
    onError(null);
  }

  function handleSetCover(id: string) {
    onChange((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      if (idx <= 0) return prev;
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      next.unshift(picked);
      return next;
    });
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-typewriter block text-[11px] font-bold uppercase tracking-wider text-ink">
          {t("uploadPhoto")}
        </span>
        <span
          className={`font-typewriter rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums ${
            items.length >= MAX_PIN_PHOTOS
              ? "border-sun/60 bg-sun/15 text-sun"
              : "border-border bg-surface-2 text-ink-muted"
          }`}
        >
          {t("uploadPhotosCount", { count: items.length, max: MAX_PIN_PHOTOS })}
        </span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        disabled={disabled || remaining <= 0}
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files)}
      />

      <div
        className={`mt-1.5 flex flex-col items-center justify-between rounded-lg border border-dashed border-kraft-line bg-surface-2/40 text-center ${
          compact ? "p-3.5" : "min-h-[218px] p-4"
        }`}
      >
        {/* Main Polaroid Preview (Cover Photo or Empty Picker) */}
        <button
          type="button"
          disabled={disabled || (coverItem === null && remaining <= 0)}
          onClick={() => {
            if (remaining > 0) {
              fileInputRef.current?.click();
            }
          }}
          className={`group block focus:outline-none ${
            remaining > 0 ? "cursor-pointer" : "cursor-default"
          }`}
          aria-label={t("chooseFile")}
        >
          <div className="polaroid relative mx-auto w-36 -rotate-1 p-1.5 group-hover:rotate-0">
            <div
              aria-hidden
              className="scotch-tape absolute -top-2.5 left-1/2 z-10 h-4 w-12 -translate-x-1/2"
            />
            {coverItem ? (
              <div className="relative aspect-square w-full overflow-hidden bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverItem.preview}
                  alt={t("coverBadge")}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.opacity = "0.25";
                  }}
                />
                <span className="font-typewriter absolute bottom-1 left-1 rounded-xs bg-ink/80 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-paper">
                  {t("coverBadge")}
                </span>
              </div>
            ) : (
              <div className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 bg-surface-2 px-2 text-ink-muted transition group-hover:text-ink">
                <span className="text-2xl text-magenta" aria-hidden>
                  📷
                </span>
                <span className="font-typewriter text-[10px] font-bold uppercase tracking-wider">
                  {t("chooseFile")}
                </span>
              </div>
            )}
          </div>
        </button>

        {/* Thumbnail Strip (up to 5 photos + add slot) */}
        {items.length > 0 && (
          <div className="mt-4 flex w-full flex-wrap items-center justify-center gap-2">
            {items.map((item, idx) => {
              const isCover = idx === 0;
              return (
                <div
                  key={item.id}
                  className={`group/thumb relative h-12 w-12 shrink-0 overflow-hidden rounded-md border-2 bg-surface ${
                    isCover
                      ? "border-magenta ring-1 ring-magenta/35"
                      : "border-border hover:border-magenta/60"
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSetCover(item.id)}
                    title={isCover ? t("coverBadge") : t("setAsCover")}
                    className="h-full w-full cursor-pointer focus:outline-none"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.preview}
                      alt={`${idx + 1}`}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.opacity = "0.25";
                      }}
                    />
                  </button>

                  {isCover && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute bottom-0 inset-x-0 bg-magenta/90 text-center font-typewriter text-[8px] font-bold uppercase leading-tight text-white"
                    >
                      {t("coverBadge")}
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(item.id);
                    }}
                    aria-label={t("removePhoto")}
                    title={t("removePhoto")}
                    className="absolute right-0.5 top-0.5 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-ink/80 text-[10px] font-bold leading-none text-paper transition hover:bg-danger hover:text-white"
                  >
                    ×
                  </button>
                </div>
              );
            })}

            {remaining > 0 && photoMode === "upload" && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                aria-label={t("addMorePhotos")}
                title={t("addMorePhotos")}
                className="flex h-12 w-12 shrink-0 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-kraft-line bg-surface/60 text-ink-muted transition hover:border-magenta hover:bg-surface hover:text-magenta"
              >
                <span className="text-base font-bold leading-none">+</span>
                <span className="font-typewriter text-[8px] font-bold">
                  {items.length}/{MAX_PIN_PHOTOS}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Link input when in link mode */}
        {photoMode === "link" && remaining > 0 && (
          <div className="mt-3 flex w-full gap-1.5">
            <input
              type="url"
              value={linkInput}
              disabled={disabled}
              onChange={(e) => setLinkInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddLink();
                }
              }}
              placeholder={t("photoPlaceholder")}
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-magenta focus:ring-2 focus:ring-magenta/15"
            />
            <button
              type="button"
              disabled={disabled || !linkInput.trim()}
              onClick={handleAddLink}
              className="font-typewriter shrink-0 rounded-lg border border-magenta bg-surface px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-magenta transition hover:bg-magenta hover:text-white disabled:opacity-50"
            >
              + {t("addPhotoLink")}
            </button>
          </div>
        )}

        {/* Helper caption & mode switch */}
        <div className="mt-3 flex flex-col items-center gap-1">
          <p className="font-typewriter text-[10px] text-ink-muted">
            {t("maxPhotosHint", { max: MAX_PIN_PHOTOS })}
          </p>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setPhotoMode((m) => (m === "upload" ? "link" : "upload"));
              onError(null);
            }}
            className="text-xs text-ink-muted underline hover:text-magenta"
          >
            ({photoMode === "upload" ? t("orPasteLink") : t("useUploadInstead")})
          </button>
        </div>
      </div>
    </div>
  );
}
