// One Unsplash photo per city we have hotels in, for the home page "Destinations" section.
// GET /functions/v1/city-photos  ->  { photos: { Cairo: {...}, Dubai: {...} } }
// The Unsplash Access Key stays here (secret UNSPLASH_ACCESS_KEY). Only the 10 cities with the most published hotels are looked up,
// so callers can't use this to run their own searches. Results are kept in memory and the response may be cached for a
// day, which keeps us inside Unsplash's 50 requests an hour demo limit.
// Unsplash guidelines followed: images are hotlinked from the returned URLs, every photo credits the photographer and
// Unsplash with utm parameters, and the download endpoint is pinged once when a photo is chosen.

const KEY = (Deno.env.get('UNSPLASH_ACCESS_KEY') ?? '').trim();
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const UTM = 'utm_source=yalla_now&utm_medium=referral';
const DAY = 24 * 60 * 60 * 1000;

const headers = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json; charset=utf-8' };
const json = (body: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Cache-Control': cache } });

type Photo = { id: string; url: string; alt: string; color: string; by: string; by_url: string; unsplash_url: string };
const cache = new Map<string, { at: number; photo: Photo | null }>();

async function photoFor(city: string): Promise<Photo | null> {
  const hit = cache.get(city);
  if (hit && Date.now() - hit.at < DAY) return hit.photo;
  // Try a specific search first, then simpler ones when it finds nothing (e.g. "Aswan city skyline").
  let r = null;
  for (const query of [`${city} city skyline`, city, city.replace(/^(North|South|East|West)\s+/i, '')]) {
    const q = new URLSearchParams({ query, orientation: 'landscape', per_page: '1', content_filter: 'high' });
    const res = await fetch(`https://api.unsplash.com/search/photos?${q}`, { headers: { Authorization: `Client-ID ${KEY}`, 'Accept-Version': 'v1' } });
    if (!res.ok) throw Object.assign(new Error(`unsplash ${res.status}`), { status: res.status });
    r = (await res.json()).results?.[0] ?? null;
    if (r) break;
  }
  const photo: Photo | null = r ? {
    id: r.id,
    url: `${r.urls.raw}&w=800&h=533&fit=crop&auto=format&q=70`,
    alt: r.alt_description ?? '',
    color: r.color ?? '#cccccc',
    by: r.user?.name ?? '',
    by_url: `${r.user?.links?.html}?${UTM}`,
    unsplash_url: `https://unsplash.com/?${UTM}`,
  } : null;
  if (r?.links?.download_location) {
    fetch(r.links.download_location, { headers: { Authorization: `Client-ID ${KEY}` } }).catch(() => {});
  }
  cache.set(city, { at: Date.now(), photo });
  return photo;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: { ...headers, 'Access-Control-Allow-Methods': 'GET' } });
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);
  if (!KEY) return json({ error: 'not_configured' }, 503, 'public, max-age=300');

  // Only the cities the Destinations section shows (most hotels first), to stay inside Unsplash's hourly limit.
  const rows = await fetch(`${SUPABASE_URL}/rest/v1/hotel_city_counts?select=city&order=hotels.desc,city.asc&limit=10`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  }).then((r) => (r.ok ? r.json() : []));
  const cities = [...new Set(rows.map((r: { city: string }) => r.city))].sort() as string[];

  const photos: Record<string, Photo | null> = {};
  for (const city of cities) {
    try {
      photos[city] = await photoFor(city);
    } catch (e) {
      const status = (e as { status?: number }).status;
      console.error('unsplash error', city, status);
      if (status === 401) return json({ error: 'key_rejected' }, 502);
      if (status === 403 || status === 429) break; // hourly limit: send what we have
    }
  }
  return json({ photos }, 200, 'public, max-age=3600, s-maxage=86400');
});
