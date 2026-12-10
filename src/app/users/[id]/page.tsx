import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTranslations, getLocale } from "next-intl/server";
import { fetchPins } from "@/lib/pinQueries";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
import { fetchProfilePassport } from "@/lib/profilePassport";
import TravelerPassport from "@/components/TravelerPassport";

export const dynamic = "force-dynamic";

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();

  const [
    {
      data: { user },
    },
    { profile },
    { posts: allJoinMe },
  ] = await Promise.all([
    supabase.auth.getUser(),
    fetchProfilePassport(supabase, id),
    fetchJoinMePosts(supabase, t("Fallback.pinner")),
  ]);

  if (!profile) notFound();

  const { pins } = await fetchPins(supabase, {
    userId: id,
    isSignedIn: Boolean(user),
    fallbackName: profile.display_name,
    fallbackAvatar: profile.avatar_url,
  });

  const userJoinMe = allJoinMe.filter((p) => p.owner_id === id);
  const isOwnProfile = Boolean(user && user.id === profile.id);

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <TravelerPassport
        profile={profile}
        email={isOwnProfile ? (user?.email ?? "") : undefined}
        pins={pins}
        joinMePosts={userJoinMe}
        isOwnProfile={isOwnProfile}
        locale={locale}
      />
    </main>
  );
}
