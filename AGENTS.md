# AGENTS.md

Instructions for AI coding agents (Codex, Claude Code and others) working in this repo.

## What YallA Now is
A hotel booking app that brings hotel information together in one place. Users can search for rooms,
explore amenities and prices, compare booking options, and choose the stay that works best for them.

## Design taste
Any UI work — new screens, components, styling, copy — must follow the house design taste in
[`.agents/skills/design-taste/SKILL.md`](.agents/skills/design-taste/SKILL.md).
Read it before writing UI code and run its "Before you finish" checklist before you say UI work is done.

## Project defaults
- GitHub repo: `ehabyani-oss/YallA-Now`
- Supabase project: "YallA Now Project", ref `grnxmkuacmbdloqzeyjl` (region eu-west-1). Use this project for all Supabase work unless told otherwise.

## Database
- Schema lives in `supabase/migrations/` (applied to the Supabase project above). Add changes as new migrations; never edit applied ones.
- Clients read the catalog (hotels, room_types, rate_plans, amenities, hotel_images, `hotel_summaries` view) directly.
- Search, booking and cancelling go through RPCs: `search_available_rooms`, `create_booking`, `cancel_booking`. Clients cannot insert or update `bookings` directly.
- The home page list comes from `search_hotels` (filters, sorting and paging run in the database, 20 hotels a page).
  The app never loads every hotel: it loads full rows only for hotels it shows (`ensureHotels` / `ensureHotelBySlug` in
  `web/src/main.js`), and the city list comes from the `hotel_city_counts` view. Keep it that way: the catalog is meant
  to grow to thousands of hotels.

## Web app
- Lives in `web/` (Vite, plain JavaScript, `@supabase/supabase-js`, Lucide icons). See `web/README.md`.
- Bookings are made only with the `create_booking` / `cancel_booking` RPCs, never by inserting into `bookings`.
- A hotel with no room types is "info only" (`isInfoOnly` in `web/src/main.js`): it is listed and searchable but shows no price and
  can't be booked. The real hotels in `supabase/seed_real_hotels.sql` and `supabase/seed_osm_hotels.sql` (imported from
  OpenStreetMap, ODbL: keep the OpenStreetMap credit) are info only until real rates are added.
- Whole countries come from OpenStreetMap through the "OSM hotels" GitHub Action (`.github/workflows/osm-hotels.yml`):
  it downloads the Geofabrik file, keeps hotels/motels/hostels/guest houses (`scripts/osm_hotels.py`) and saves JSON on the
  `data/osm-hotels` branch. `supabase/seed_osm_egypt.sql` was made from that (rows matched on `hotels.osm_ref`).
  Stars come from OSM's `stars` tag and are missing for most hotels; leave them empty rather than guessing.
  `supabase/seed_osm_arab.sql` covers the other Arab countries (regions in `scripts/osm_regions.txt`): country from Natural
  Earth borders, city = nearest Natural Earth populated place, with Arabic names in `hotels.city_ar` / `country_ar`.
- The Arabic interface shows `city_ar` / `country_ar` when set (`placeCity`, `placeLine` in `web/src/main.js`); search
  matches both languages through `hotels.search_text`.
- Hotel pages show a Leaflet map (`web/src/map.js`, loaded only when needed) with OpenStreetMap tiles; keep the
  OpenStreetMap attribution. Sample hotels (`hotels.is_sample`) are fictional, so their map shows an approximate area, not a pin.
- Hotel pages show the weather for the stay from Open-Meteo (free, no key, called from the browser). It forecasts about
  16 days ahead, so only nights inside that window are shown; keep the Open-Meteo credit link (CC BY 4.0).
  Open-Meteo's free plan is for non-commercial use: switch to their paid plan before the app makes money.
- The header currency picker shows approximate prices (`web/src/currency.js`, ExchangeRate-API open endpoint, no key).
  Rates are cached until their next daily update, as its terms ask. Bookings are always charged in the hotel's currency.
  Data credits (OpenStreetMap, Open-Meteo, ExchangeRate-API) live in the site footer; keep them.
- The home page "Destinations" section gets one Unsplash photo per city from the `city-photos` Edge Function
  (`/api/photos`). The key is the Edge Function secret `UNSPLASH_ACCESS_KEY`; without it the cards show an icon instead.
  Keep the photographer and Unsplash credit links (with the utm parameters) under each photo.
- Hotel photos with `hotel_images.source = 'wikimedia_commons'` are free-licensed photos found by the OSM hotels workflow
  (`scripts/wikimedia_photos.py`, imported from `supabase/seed_wikimedia_photos.sql`). Their licenses require credit:
  always show author, license and the Commons link next to them (`imageCredit` in `web/src/main.js`).
  Never add hotel photos copied from search engines or hotel websites: they are copyrighted.
- Brand files are in `web/public/brand/`: the header wordmark (`yalla-now-wordmark.png`, transparent, and a `-dark` copy
  with white letters for dark mode), app icons (`icon-192/512.png`, `apple-touch-icon.png`, in `manifest.webmanifest`),
  the browser tab icon (`favicon-32/64.png`, the green pin) and the link preview image (`og-image.png`, 1200x630).
- Amenity icons are picked in the app from `amenities.code` (`AMENITY_ICONS` in `web/src/main.js`); `amenities.icon` is ignored.

## Tripadvisor
- Hotel pages show live Tripadvisor ratings, reviews and photos from the Supabase Edge Function `tripadvisor`
  (`supabase/functions/tripadvisor`), reached at `/api/ta/hotel/<hotel id>` (Vercel rewrite in `deploy/vercel.json`, Vite proxy in dev).
- The API key lives only in the Edge Function secret `TRIPADVISOR_API_KEY`. Never put it in the web app or the repo.
- Store only `hotels.tripadvisor_location_id`. Tripadvisor's terms forbid caching or storing anything else, so do not save
  ratings, reviews or photos in tables, localStorage or a CDN cache.
- Keep the required links back to Tripadvisor (name, review count, photos, "Read more…", "More on Tripadvisor",
  "Write a review", "See all photos") and keep `/api/` disallowed in `web/public/robots.txt`.
