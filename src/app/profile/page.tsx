import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTranslations, getLocale } from "next-intl/server";
import { ANONYMOUS } from "@/lib/constants";
import { fetchPins } from "@/lib/pinQueries";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
import {
  fetchProfilePassport,
  normalizeProfilePassport,
} from "@/lib/profilePassport";
import TravelerPassport from "@/components/TravelerPassport";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login?next=/profile");

  const [{ profile }, { posts: allJoinMe }] = await Promise.all([
    fetchProfilePassport(supabase, user.id),
    fetchJoinMePosts(supabase, t("Fallback.pinner")),
  ]);

  const resolvedProfile =
    profile ??
    normalizeProfilePassport({
      id: user.id,
      display_name: ANONYMOUS,
      avatar_url: "",
      bio: "",
    });

  const { pins } = await fetchPins(supabase, {
    userId: user.id,
    isSignedIn: true,
    fallbackName: resolvedProfile.display_name || t("Fallback.pinner"),
    fallbackAvatar: resolvedProfile.avatar_url ?? "",
  });

  const userJoinMe = allJoinMe.filter((p) => p.owner_id === user.id);
  const needsOnboarding = !profile || profile.display_name === ANONYMOUS;

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <TravelerPassport
        profile={resolvedProfile}
        email={user.email ?? ""}
        pins={pins}
        joinMePosts={userJoinMe}
        isOwnProfile
        needsOnboarding={needsOnboarding}
        locale={locale}
      />
    </main>
  );
}
