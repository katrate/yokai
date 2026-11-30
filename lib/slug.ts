/** URL-safe slug for an anime title: "Attack on Titan Season 2" -> "attack-on-titan-season-2" */
export function animeSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
