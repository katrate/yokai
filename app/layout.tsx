import type { Metadata } from "next";
import { getSiteUrl } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: "Yokai | Anime & Manga",
  description: "Yokai — watch anime and read manga online.",
  icons: {
    icon: "/favicon.jpg",
    apple: "/favicon.jpg",
  },
  openGraph: {
    siteName: "Yokai",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const fetcherUrl = process.env.NEXT_PUBLIC_MANGA_FETCHER_URL;
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/favicon.jpg" type="image/jpeg" />
        <link rel="apple-touch-icon" href="/favicon.jpg" />
        {fetcherUrl && (
          <script
            dangerouslySetInnerHTML={{
              __html: `window.__MANGA_FETCHER_URL = ${JSON.stringify(fetcherUrl)};`,
            }}
          />
        )
        }
      </head>
      <body className="min-h-screen bg-[#090a0f] text-gray-100 antialiased">
        {children}
      </body>
    </html>
  );
}
