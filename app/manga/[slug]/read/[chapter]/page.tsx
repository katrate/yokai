import type { Metadata } from "next";
import MangaReaderClient from "@/components/MangaReaderClient";

export const revalidate = 600;

export async function generateMetadata({ params }: { params: { slug: string; chapter: string } }): Promise<Metadata> {
  const title = decodeURIComponent(params.slug).replace(/-+/g, " ").trim();
  return {
    title: `Ch. ${params.chapter} — ${title} | Yokai`,
    description: `Read chapter ${params.chapter} of ${title}.`,
  };
}

export default function MangaReadPage({ params }: { params: { slug: string; chapter: string } }) {
  // Entire page is client-side: WeebCentral is only reachable from the user's
  // browser (Cloudflare blocks Vercel's datacenter IP).
  return (
    <main className="min-h-screen bg-[#07090f] text-gray-100 font-sans">
      <MangaReaderClient slug={params.slug} requestedChapter={params.chapter} />
    </main>
  );
}
