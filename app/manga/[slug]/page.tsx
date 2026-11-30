import type { Metadata } from "next";
import MangaInfoContent from "@/components/MangaInfoContent";

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  // Server can't reach WeebCentral (Cloudflare blocks Vercel egress), so
  // derive a basic title from the URL slug and let the client fetch the real
  // metadata from the user's browser.
  const title = decodeURIComponent(params.slug).replace(/-+/g, " ").trim();
  return {
    title: `${title} | Yokai`,
    description: `Read ${title} online.`,
  };
}

export default function MangaInfoPage({ params }: { params: { slug: string } }) {
  // The entire body is a client component that searches WeebCentral from the
  // user's browser (bypasses Cloudflare) and shows a loading state until it
  // resolves. The server never tries to reach WeebCentral directly.
  return <MangaInfoContent slug={params.slug} />;
}
