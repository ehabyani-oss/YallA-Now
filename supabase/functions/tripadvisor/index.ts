// Tripadvisor proxy for YallA Now.
// GET /functions/v1/tripadvisor/hotel/<hotel uuid>?lang=ar|en
// Looks up the hotel's Tripadvisor Location ID and returns live rating, latest reviews and photos
// from the Tripadvisor Terra API. The API key stays here (secret TRIPADVISOR_API_KEY).
// Per Tripadvisor's caching policy nothing is cached or stored: every response is no-store.

const TERRA = 'https://terra.tripadvisor.com/api';
const API_KEY = Deno.env.get('TRIPADVISOR_API_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REVIEWS_SHOWN = 5;
const PHOTOS_SHOWN = 6;

const baseHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Type': 'application/json; charset=utf-8',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: baseHeaders });

// Best-effort limit per client so the page can't be used to burn the Tripadvisor quota.
const hits = new Map<string, { n: number; t: number }>();
function limited(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.t > 60_000) {
    hits.set(ip, { n: 1, t: now });
    return false;
  }
  h.n += 1;
  return h.n > 30;
}

type Tr = { language?: string; primary?: boolean; value?: string };
function pick(list: Tr[] | undefined, lang: string) {
  if (!Array.isArray(list) || !list.length) return '';
  return (list.find((x) => x.language?.startsWith(lang)) ?? list.find((x) => x.primary) ?? list[0]).value ?? '';
}
// publish_ts may be epoch seconds, epoch milliseconds or an ISO string.
function toIso(ts: unknown) {
  if (typeof ts === 'number') return new Date(ts < 1e12 ? ts * 1000 : ts).toISOString();
  if (typeof ts === 'string' && !Number.isNaN(Date.parse(ts))) return new Date(ts).toISOString();
  return null;
}
const https = (u?: string) => (typeof u === 'string' && u.startsWith('https://') ? u : null);

async function terra(path: string, params: Record<string, string>) {
  const url = new URL(TERRA + path);
  url.searchParams.set('version', '1');
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { 'X-API-Key': API_KEY, Accept: 'application/json' } });
  if (!res.ok) throw Object.assign(new Error(`Tripadvisor ${res.status}`), { status: res.status });
  return res.json();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: baseHeaders });
  if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405);

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (limited(ip)) return json({ error: 'rate_limited' }, 429);

  const url = new URL(req.url);
  const match = url.pathname.match(/\/hotel\/([^/]+)\/?$/);
  if (!match || !UUID.test(match[1])) return json({ error: 'not_found' }, 404);
  const hotelId = match[1];
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'ar';

  if (!API_KEY) return json({ error: 'not_configured' }, 503);

  // Which Tripadvisor location is this hotel? (Only published hotels.)
  const lookup = await fetch(
    `${SUPABASE_URL}/rest/v1/hotels?select=tripadvisor_location_id&is_published=eq.true&id=eq.${hotelId}`,
    { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } },
  );
  if (!lookup.ok) return json({ error: 'lookup_failed' }, 502);
  const rows = await lookup.json();
  const locationId: string | undefined = rows?.[0]?.tripadvisor_location_id;
  if (!locationId) return json({ error: 'not_linked' }, 404);

  const locale = lang === 'ar' ? 'ar' : 'en-US';
  try {
    const [loc, reviews, photos] = await Promise.all([
      terra(`/locations/${locationId}`, { locale }),
      terra(`/locations/${locationId}/reviews`, { size: String(REVIEWS_SHOWN), page: '1' }).catch(() => ({ data: [] })),
      terra(`/locations/${locationId}/photos`, { size: String(PHOTOS_SHOWN), page: '1', locale }).catch(() => ({ data: [] })),
    ]);

    const tr = loc.traveler_ratings ?? {};
    const links = loc.urls?.tripadvisor ?? {};
    return json({
      location: {
        id: loc.id,
        name: pick(loc.names, lang),
        rating: tr.overall?.rating ?? null,
        review_count: tr.overall?.count ?? 0,
        rating_icon_url: https(tr.overall?.icon_url),
        subratings: (tr.subratings ?? []).map((s: Record<string, unknown>) => ({ name: s.type_name, rating: s.rating })),
        ranking: loc.rankings?.[0]?.display_text ?? null,
        awards: (loc.awards ?? []).slice(0, 3).map((a: Record<string, any>) => ({ name: a.name, year: a.year, image_url: https(a.image?.url) })),
        photo_count: loc.photos?.total_count ?? 0,
        links: { main: https(links.main), photos: https(links.photos), write_review: https(links.write_review) },
      },
      reviews: (reviews.data ?? []).map((r: Record<string, any>) => ({
        id: r.id,
        title: pick(r.title, lang),
        text: pick(r.text, lang),
        rating: r.rating,
        rating_icon_url: https(r.rating_icon_url?.url),
        published: toIso(r.publish_ts),
        travel_date: r.travel_date ?? null,
        trip_type: r.trip_type ?? null,
        url: https(r.url),
        user: { name: r.user?.username ?? '', avatar_url: https(r.user?.avatar_url?.url) },
      })),
      photos: (photos.data ?? [])
        .map((p: Record<string, any>) => ({ id: p.id, url: https(p.photo?.original_size_url), caption: p.caption ?? '', by: p.user?.username ?? '' }))
        .filter((p: { url: string | null }) => p.url),
    });
  } catch (e) {
    const status = (e as { status?: number }).status ?? 0;
    console.error('tripadvisor error', status, (e as Error).message);
    if (status === 404) return json({ error: 'location_not_found' }, 404);
    if (status === 401 || status === 403) return json({ error: 'key_rejected' }, 502);
    if (status === 429) return json({ error: 'quota_exceeded' }, 503);
    return json({ error: 'upstream_failed' }, 502);
  }
});
