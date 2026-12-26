// Admin helper for linking YallA Now hotels to Tripadvisor. Not used by the web app.
// Every request needs header `x-admin-token` matching admin_settings.tripadvisor_admin_token
// (a server-only table; read it with SQL in the Supabase dashboard).
//
// GET  /tripadvisor-admin/candidates      Catalog search for each published, info-only hotel (no room types) that has
//                                          no Location ID yet. Sample hotels with rooms are fictional, so they're skipped.
//                                          Returns the top matches so a person can pick the right one.
// POST /tripadvisor-admin/sync-allowlist  Adds every hotels.tripadvisor_location_id to the Tripadvisor allowlist
//                                          (APPEND only; never removes). Callers can't choose the IDs.
// GET  /tripadvisor-admin/key-check       Describes the saved key's shape (never its value) and asks Tripadvisor whether it's valid.

const TERRA = 'https://terra.tripadvisor.com/api';
const RAW_KEY = Deno.env.get('TRIPADVISOR_API_KEY') ?? '';
// Strip spaces, new lines and wrapping quotes that sneak in when a key is pasted.
const API_KEY = RAW_KEY.trim().replace(/^["']|["']$/g, '').trim();
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const CANDIDATES_PER_HOTEL = 3;

const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body, null, 2), { status, headers });

const COUNTRY_CODES: Record<string, string> = {
  Egypt: 'EG', 'United Arab Emirates': 'AE', Jordan: 'JO', 'Türkiye': 'TR', Turkey: 'TR', Morocco: 'MA',
};

async function db(path: string) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } });
  if (!res.ok) throw new Error(`db ${res.status}`);
  return res.json();
}

function sameText(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

async function terra(path: string, init: RequestInit = {}) {
  const url = `${TERRA}${path}${path.includes('?') ? '&' : '?'}version=1`;
  const res = await fetch(url, { ...init, headers: { 'X-API-Key': API_KEY, Accept: 'application/json', ...(init.headers ?? {}) } });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Tr = { value?: string; primary?: boolean };
const primary = (list?: Tr[]) => (Array.isArray(list) ? (list.find((x) => x.primary) ?? list[0])?.value ?? '' : '');

Deno.serve(async (req) => {
  if (!API_KEY || !SERVICE_KEY) return json({ error: 'not_configured' }, 503);
  const given = req.headers.get('x-admin-token') ?? '';
  const rows = await db('admin_settings?select=value&key=eq.tripadvisor_admin_token');
  const expected: string = rows?.[0]?.value ?? '';
  if (!expected || !given || !sameText(given, expected)) return json({ error: 'forbidden' }, 403);

  const path = new URL(req.url).pathname;

  if (req.method === 'GET' && path.endsWith('/candidates')) {
    const all = await db('hotels?select=id,slug,name,city,country,address,room_types(id)&is_published=eq.true&tripadvisor_location_id=is.null&order=name');
    const hotels = all.filter((h: { room_types: unknown[] }) => !h.room_types.length);
    const out = [];
    for (const h of hotels) {
      const q = new URLSearchParams({ query: h.name, geo_name: h.city, category: 'HOTEL', size: String(CANDIDATES_PER_HOTEL) });
      if (COUNTRY_CODES[h.country]) q.set('country_code', COUNTRY_CODES[h.country]);
      const r = await terra(`/catalog/locations/search?${q}`);
      out.push({
        slug: h.slug, name: h.name, city: h.city, status: r.status,
        error: r.status === 200 ? undefined : r.body,
        matches: (r.body?.data ?? []).map((m: Record<string, any>) => ({
          id: String(m.id), name: primary(m.names), address: m.addresses?.[0] ?? null,
          rating: m.overall_rating ?? null, url: m.urls?.tripadvisor?.main ?? m.urls?.main ?? null,
        })),
      });
      await sleep(1100); // search endpoints allow about 1 request a second
    }
    return json({ hotels: out });
  }

  if (req.method === 'POST' && path.endsWith('/sync-allowlist')) {
    const linked = await db('hotels?select=tripadvisor_location_id&tripadvisor_location_id=not.is.null');
    const ids = [...new Set(linked.map((h: { tripadvisor_location_id: string }) => Number(h.tripadvisor_location_id)))];
    if (!ids.length) return json({ submitted: 0 });
    const r = await terra('/allowlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operation_type: 'APPEND', allowlist: ids }) });
    return json({ submitted: ids.length, status: r.status, result: r.body }, r.status === 200 ? 200 : 502);
  }

  if (req.method === 'GET' && path.endsWith('/key-check')) {
    const r = await terra('/catalog/locations/search?query=Burj%20Al%20Arab&category=HOTEL&size=1');
    return json({
      length_saved: RAW_KEY.length,
      length_after_cleanup: API_KEY.length,
      had_spaces_or_newlines_at_ends: RAW_KEY !== RAW_KEY.trim(),
      had_wrapping_quotes: /^["']|["']$/.test(RAW_KEY.trim()),
      is_the_example_from_the_chat: API_KEY.toUpperCase() === 'A1B2C3D4E5F6G7H8I9J0K1L2M3N4O5P6',
      has_spaces_inside: /\s/.test(API_KEY),
      character_types: { letters: /[A-Za-z]/.test(API_KEY), digits: /\d/.test(API_KEY), dashes: API_KEY.includes('-'), other: /[^A-Za-z0-9-]/.test(API_KEY) },
      tripadvisor_status: r.status,
      tripadvisor_detail: r.status === 200 ? 'ok' : r.body?.detail ?? r.body,
    });
  }

  return json({ error: 'not_found' }, 404);
});
