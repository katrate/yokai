import { redirect } from "next/navigation";

/**
 * Someone may guess /watch/{slug}/s1/ep2 instead of the canonical
 * /{slug}/watch/s1/ep2. Send them to the real page with query params intact.
 */
export default function LegacyWatchRedirect({
  params,
  searchParams,
}: {
  params: { slug: string; season: string; episode: string };
  searchParams: Record<string, string | string[] | undefined>;
}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (typeof value === "string") query.set(key, value);
  }
  const qs = query.toString() ? `?${query.toString()}` : "";
  redirect(`/${params.slug}/watch/${params.season}/${params.episode}${qs}`);
}
