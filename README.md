# yokai

Anime catalog and reader surfaces built with Next.js.

Browse anime and manga listings, search, and open episode/chapter viewers. Content is sourced from external providers and proxied through the app's API routes so the frontend stays on the same origin.

## What it does

- Anime and manga listing pages.
- Search and provider-backed lookups.
- Episode/season/episode and chapter reading routes.
- API routes for search, seasons, and image proxying.

## Stack

- Next.js 14 (App Router).
- React 18, TypeScript.
- Tailwind CSS + Autoprefixer + PostCSS.
- Server-side fetching via custom API routes and lib helpers.

## Get started

```bash
npm install
npm run dev
```

Open the dev server URL and browse the home, anime, and manga sections.

## Project layout

- `app/` — Next.js App Router pages and API routes.
- `lib/` — data fetching and provider helpers (Anilist, HiAnimes, Suge, manga clients, history, slug helpers).
- `app/api/` — API routes for search, seasons, and image proxying.

## Notes

- This is a personal project, not an official client for any service.
- Do not use it to access content you do not have rights to.
- External providers may change without notice; the fetchers may need updates when they do.