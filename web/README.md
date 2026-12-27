# Yalla Now web app

Hotel search and booking app on Supabase (project `grnxmkuacmbdloqzeyjl`). Arabic (right to left) by default, with an English toggle.

## Run it

```bash
cd web
npm install
npm run dev        # http://localhost:5173
npm run build      # static files in dist/, deploy anywhere (Vercel, Netlify, Supabase Storage…)
```

The Supabase URL and publishable key are in `src/config.js`. The publishable key is safe in the browser: the database's row level security decides what it can do. To point at another project, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `web/.env`.

## What it does and where data goes

| In the app | In Supabase |
|---|---|
| Hotel list, photos, amenities, rooms, options | reads `hotels`, `hotel_images`, `hotel_amenities`, `room_types`, `rate_plans`, `reviews` |
| Search by dates and guests | `search_available_rooms` function (only options with rooms free) |
| Sign up / sign in | Supabase Auth; a `profiles` row is created on sign-up |
| Heart a hotel | insert / delete in `favorites` |
| Book | `create_booking` function: price and availability are worked out on the server, row added to `bookings` |
| Cancel | `cancel_booking` function: `bookings.status` becomes `cancelled` |
| Edit name and phone | update `profiles` |
| Review a past stay | insert in `reviews` |

Pages use the URL hash (`#/hotel/<slug>`, `#/account`, `#/compare`, `#/signin`), so a refresh stays on the same page and reloads from the database.

## Files
- `src/main.js`: state, data loading, views and actions
- `src/i18n.js`: Arabic and English text, database error messages translated for people
- `src/style.css`: design tokens (light and dark) per `.agents/skills/design-taste/SKILL.md`

## Deployment (Vercel)

Live at https://yalla-now.vercel.app (Vercel project `yalla-now`, team Ehab Yanni).

Vercel isn't linked to GitHub, so each deploy uploads `deploy/vercel-build.sh` alone. That script downloads one pinned commit of this public repo and builds `web/`. Project settings: install command `echo skip`, build command `sh build.sh`, output directory `dist`.

To deploy a newer version: push, put the new commit SHA in `deploy/vercel-build.sh`, and deploy that file again. Connecting the GitHub integration in Vercel would make deploys automatic on push.

## Tripadvisor (live ratings and reviews)
1. Get a Tripadvisor Terra (Discover) API key at tripadvisor.com/developers.
2. In Supabase: Edge Functions → Secrets, add `TRIPADVISOR_API_KEY`.
3. Set `hotels.tripadvisor_location_id` for each real hotel: the number after `-d` in its Tripadvisor URL.

Until both are set the block stays hidden. Each hotel page view costs about 3 billable calls (details, reviews, photos).

### Linking hotels (admin)
The `tripadvisor-admin` Edge Function needs header `x-admin-token` (value: `select value from admin_settings where key = 'tripadvisor_admin_token'`).
- `GET /functions/v1/tripadvisor-admin/key-check`: is the saved key valid (shows its shape, never its value)
- `GET /functions/v1/tripadvisor-admin/candidates`: catalog matches for info-only hotels with no Location ID
- `POST /functions/v1/tripadvisor-admin/sync-allowlist`: add every saved Location ID to the Tripadvisor allowlist

Tripadvisor only returns details, reviews and photos for IDs on your allowlist, so run sync after setting IDs.

## Rebuilding the database
Run in the Supabase SQL editor, in this order:
1. Every file in `supabase/migrations/` (oldest first)
2. `supabase/seed.sql`: amenities and 7 sample hotels
3. `supabase/seed_extra_hotels.sql`: 3 more sample hotels
4. `supabase/seed_real_hotels.sql`: 8 real hotels, info only
5. `supabase/seed_osm_hotels.sql`: 29 real hotels from OpenStreetMap (name, stars, address, coordinates), info only
6. `supabase/seed_osm_egypt.sql`: 1,634 hotels in Egypt from OpenStreetMap (via the OSM hotels GitHub Action), info only
7. `supabase/seed_osm_arab.sql`: 17,357 hotels in 20 other Arab countries from OpenStreetMap, info only
8. `supabase/seed_osm_mauritania.sql`: 258 hotels in Mauritania from OpenStreetMap, info only
9. `supabase/seed_wikimedia_photos.sql`: free-licensed hotel photos from Wikimedia Commons (credited in the app)

Edge Functions live in `supabase/functions/`. Secrets (`TRIPADVISOR_API_KEY`) and the admin token are never in the repo.

## Unsplash city photos
1. Create a free app at unsplash.com/developers and copy its **Access Key** (not the Secret key).
2. Supabase → Edge Functions → Secrets: add `UNSPLASH_ACCESS_KEY`.
The Destinations cards then show a photo of each city with the photographer's credit.
