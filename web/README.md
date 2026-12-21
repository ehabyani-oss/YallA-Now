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
