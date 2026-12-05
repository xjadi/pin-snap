import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { fetchPins } from "@/lib/pinQueries";
import AddPinMap from "@/app/add/AddPinMap";

export const dynamic = "force-dynamic";

export default async function AddPinPage({
  searchParams,
}: {
  searchParams?: Promise<{ gem?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const initialHiddenGem = sp?.gem === "1";

  const t = await getTranslations("Add");
  const tFallback = await getTranslations("Fallback");
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login?next=/add");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, avatar_url")
    .eq("id", user.id)
    .single();

  const { pins: existingPins } = await fetchPins(supabase, {
    isSignedIn: true,
    fallbackName: profile?.display_name ?? tFallback("pinner"),
    fallbackAvatar: profile?.avatar_url ?? "",
  });

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <div className="archival-sheet relative overflow-visible">
        {/* Top-left angled paper note strip matching new-pin.png */}
        <div className="font-typewriter absolute -top-3.5 left-5 z-20 -rotate-1 rounded-xs border border-border bg-surface-2 px-3 py-1 text-[11px] font-bold text-ink-muted shadow-xs">
          · Pin somewhere you&apos;ve actually been.
        </div>

        <div className="overflow-hidden rounded-xl">
          <div className="airmail-stripe" />

          <div className="p-5 sm:p-8">
            {/* Header matching new-pin.png */}
            <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
                  NEW FIELD ENTRY
                </h1>
              </div>

              <div className="flex flex-col items-end gap-2">
                <span className="rubber-stamp rotate-1 text-[10px] text-magenta">
                  LOCATION LOG · PINSNAP
                </span>
                <p className="max-w-sm text-right text-xs text-ink-muted sm:text-sm">
                  {t("subtitle")}
                </p>
              </div>
            </div>

            <AddPinMap
              existingPins={existingPins}
              initialHiddenGem={initialHiddenGem}
              locale={locale}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
