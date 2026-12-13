import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { fetchPinnersDirectoryData } from "@/lib/pinnerConnections";
import PinnersDirectory, { type DirectoryTab } from "./PinnersDirectory";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [tPinners, tBrand] = await Promise.all([
    getTranslations("Pinners"),
    getTranslations("Brand"),
  ]);
  return {
    title: `${tPinners("title")} | ${tBrand("name")}`,
    description: tPinners("subtitle"),
  };
}

export default async function PinnersPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; q?: string; country?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const [locale, supabase] = await Promise.all([getLocale(), createClient()]);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const initialData = await fetchPinnersDirectoryData(supabase, user?.id ?? null);

  let initialTab: DirectoryTab;
  if (sp?.tab === "connected") {
    initialTab = "connected";
  } else if (sp?.tab === "discover") {
    initialTab = "discover";
  } else if (user && initialData.myPinners.length > 0) {
    initialTab = "connected";
  } else {
    initialTab = "discover";
  }

  return (
    <main className="mx-auto mb-gutter-xl flex w-full max-w-4xl flex-1 flex-col gap-gutter-lg px-gutter-md pb-section pt-gutter-lg md:px-gutter-lg">
      <PinnersDirectory
        initialData={initialData}
        locale={locale}
        initialTab={initialTab}
        initialQuery={sp?.q ?? ""}
        initialCountry={sp?.country ?? "all"}
      />
    </main>
  );
}
