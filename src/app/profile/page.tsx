import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTranslations, getLocale } from "next-intl/server";
import { ANONYMOUS } from "@/lib/constants";
import { fetchPins } from "@/lib/pinQueries";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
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

  const [{ data: profile }, { posts: allJoinMe }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, display_name, avatar_url, bio, created_at")
      .eq("id", user.id)
      .single(),
    fetchJoinMePosts(supabase, t("Fallback.pinner")),
  ]);

  const { pins } = await fetchPins(supabase, {
    userId: user.id,
    isSignedIn: true,
    fallbackName: profile?.display_name ?? t("Fallback.pinner"),
    fallbackAvatar: profile?.avatar_url ?? "",
  });

  const userJoinMe = allJoinMe.filter((p) => p.owner_id === user.id);
  const needsOnboarding = !profile || profile.display_name === ANONYMOUS;

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <TravelerPassport
        profile={
          profile ?? {
            id: user.id,
            display_name: ANONYMOUS,
            avatar_url: "",
            bio: "",
          }
        }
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
