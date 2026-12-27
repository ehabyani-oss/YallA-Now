import './style.css';
import {
  createIcons, Wifi, Waves, Dumbbell, Sparkles, Car, Bus, Utensils, Umbrella, Baby, Snowflake, Wine, DoorOpen,
  Eye, CookingPot, Bath, Laptop, Coffee, Heart, Search, MapPin, Star, User, X, Check, Languages, ArrowLeft,
  ArrowRight, Calendar, Users, LogOut, Scale, CircleAlert, ExternalLink, BedDouble, Ruler, Hotel, Trash2,
  CircleCheck, Info, Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudLightning, Droplets,
} from 'lucide';
import { db } from './supabase.js';
import { t, getLang, setLang, errorText, CITY_ALIASES } from './i18n.js';
import { DISPLAY_CURRENCIES, getDisplayCurrency, setDisplayCurrency, loadRates, convert } from './currency.js';

const ICONS = {
  Wifi, Waves, Dumbbell, Sparkles, Car, Bus, Utensils, Umbrella, Baby, Snowflake, Wine, DoorOpen, Eye, CookingPot,
  Bath, Laptop, Coffee, Heart, Search, MapPin, Star, User, X, Check, Languages, ArrowLeft, ArrowRight, Calendar,
  Users, LogOut, Scale, CircleAlert, ExternalLink, BedDouble, Ruler, Hotel, Trash2, CircleCheck, Info,
  Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudLightning, Droplets,
};
// The icon is chosen from the amenity code, so the app doesn't depend on what's stored in amenities.icon.
const AMENITY_ICONS = {
  wifi: 'wifi', pool: 'waves', gym: 'dumbbell', spa: 'sparkles', parking: 'car', airport_shuttle: 'bus',
  restaurant: 'utensils', beach: 'umbrella', family: 'baby', air_con: 'snowflake', minibar: 'wine',
  balcony: 'door-open', sea_view: 'eye', kitchenette: 'cooking-pot', bathtub: 'bath', workspace: 'laptop',
  breakfast: 'coffee',
};

// ─── State ────────────────────────────────────────────────────────────────────
const MAX_COMPARE = 3;
const todayISO = () => toISO(new Date());
function toISO(d) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
const nightsBetween = (a, b) => Math.round((new Date(`${b}T12:00:00`) - new Date(`${a}T12:00:00`)) / 864e5);

function initialSearch() {
  const saved = JSON.parse(localStorage.getItem('yalla.search') || 'null');
  const fresh = { q: '', checkIn: addDays(todayISO(), 1), checkOut: addDays(todayISO(), 4), adults: 2, children: 0, rooms: 1 };
  if (!saved || saved.checkIn < todayISO()) return fresh;
  return { ...fresh, ...saved };
}

const state = {
  authReady: false, // false until Supabase has restored any saved session
  session: null,
  user: null,
  profile: null,
  favorites: new Set(),
  hotels: [],
  catalogStatus: 'loading', // city list for Destinations: loading | ready | error
  cities: [], // [{ city, country, hotels }] from the hotel_city_counts view, most hotels first
  hotelCache: new Map(), // id -> full hotel row; only the hotels we have shown are loaded
  missingSlugs: new Set(), // slugs that don't match a published hotel
  results: { status: 'idle', items: [], total: 0 }, // server search: items are { id, best }
  availability: [], // rows from search_available_rooms
  availabilityStatus: 'loading',
  availabilityError: null,
  search: initialSearch(),
  filter: 'all',
  sort: 'price-asc',
  compare: JSON.parse(sessionStorage.getItem('yalla.compare') || '[]'),
  bookingPlanId: null,
  bookingError: null,
  bookings: [],
  bookingsStatus: 'idle',
  cancelConfirmId: null,
  reviewOpenId: null,
  ta: { key: null, status: 'idle', data: null },
  cityPhotos: { status: 'idle', photos: {} }, // Unsplash photos for the Destinations section
  weather: { key: null, status: 'idle', days: [], partial: false }, // Open-Meteo forecast for the open hotel page // live Tripadvisor block for the open hotel page (never stored)
};

const app = document.getElementById('main');

// ─── Helpers ──────────────────────────────────────────────────────────────────
const esc = (v = '') =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const safeUrl = (u) => (/^https:\/\//i.test(u || '') ? u : '');
const icon = (name, cls = '') => `<i data-lucide="${name}" class="icon ${cls}" aria-hidden="true"></i>`;
const locale = () => (getLang() === 'ar' ? 'ar-EG' : 'en-GB');

function money(value, currency) {
  try {
    return new Intl.NumberFormat(locale(), { style: 'currency', currency: currency || 'USD', maximumFractionDigits: 0 }).format(Number(value || 0));
  } catch {
    return `${Math.round(Number(value || 0))} ${currency || ''}`;
  }
}
// "≈ US$78" under a price when the person picked a display currency that differs from the hotel's.
function approx(value, currency) {
  const to = getDisplayCurrency();
  if (!to || to === currency) return '';
  const v = convert(value, currency, to);
  if (v == null) return '';
  return `<span class="approx muted small" title="${esc(t('approxNote'))}">≈ ${money(v, to)}</span>`;
}
const fmtDate = (iso) =>
  new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T12:00:00`));
const fmtTime = (time) => (time ? time.slice(0, 5) : '');

function stars(n) {
  const count = Math.max(0, Math.min(5, Number(n) || 0));
  if (!count) return '';
  return `<span class="stars" aria-label="${count} ${t('stars')}">${Array.from({ length: count }, () => icon('star', 'icon-star')).join('')}</span>`;
}

let toastTimer;
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

// Photos from Wikimedia Commons carry a free license that requires credit: author, license and a link to the file.
function imageCredit(img, { short = false } = {}) {
  if (!img?.source) return '';
  const author = img.author ? esc(img.author.length > 40 && short ? `${img.author.slice(0, 38)}…` : img.author) : t('unknownAuthor');
  const license = img.license
    ? (safeUrl(img.license_url) ? `<a href="${esc(img.license_url)}" target="_blank" rel="noopener license">${esc(img.license)}</a>` : esc(img.license))
    : '';
  const file = safeUrl(img.source_url) ? `<a href="${esc(img.source_url)}" target="_blank" rel="noopener">Wikimedia Commons</a>` : 'Wikimedia Commons';
  return short
    ? `<p class="img-credit" dir="auto">${t('photoCredit')} ${author}${license ? ` · ${license}` : ''} · ${file}</p>`
    : `<li dir="auto">${t('photoCredit')} ${author}${license ? ` · ${license}` : ''} · ${file}</li>`;
}

function hotelImages(h) {
  return (h.hotel_images || []).filter((i) => !i.room_type_id && safeUrl(i.url)).sort((a, b) => a.sort_order - b.sort_order);
}
function roomImage(h, roomId) {
  return (h.hotel_images || []).find((i) => i.room_type_id === roomId && safeUrl(i.url))?.url || hotelImages(h)[0]?.url || '';
}
const hotelAmenities = (h) => (h.hotel_amenities || []).map((x) => x.amenities).filter(Boolean);
const roomAmenities = (r) => (r.room_type_amenities || []).map((x) => x.amenities).filter(Boolean);
const allAmenityCodes = (h) =>
  new Set([...hotelAmenities(h), ...(h.room_types || []).flatMap(roomAmenities)].map((a) => a.code));
const ratingOf = (h) => {
  const r = h.reviews || [];
  return r.length ? { avg: r.reduce((s, x) => s + x.rating, 0) / r.length, count: r.length } : null;
};
const offersFor = (hotelId) => state.availability.filter((o) => o.hotel_id === hotelId);
const cheapest = (offers) => offers.reduce((best, o) => (!best || Number(o.nightly_price) < Number(best.nightly_price) ? o : best), null);
// A hotel with no room types is listed for information only: no prices, no booking.
const hasCoords = (h) => Number.isFinite(Number(h.latitude)) && Number.isFinite(Number(h.longitude)) && h.latitude !== null && h.longitude !== null;
const isInfoOnly = (h) => !(h.room_types || []).length;
const isPartner = (plan) => Boolean(plan.external_booking_url);

function amenityChip(a) {
  return `<li class="chip-static">${icon(AMENITY_ICONS[a.code] || 'check')}<span>${esc(a.name)}</span></li>`;
}

function validateSearch(s) {
  if (!s.checkIn || !s.checkOut || s.checkOut <= s.checkIn) return t('datesInvalid');
  if (s.checkIn < todayISO()) return t('datesPast');
  if (nightsBetween(s.checkIn, s.checkOut) > 30) return t('stayTooLong');
  if (!(s.adults >= 1)) return t('partyInvalid');
  return null;
}

// ─── Tripadvisor ──────────────────────────────────────────────────────────────
// Ratings, reviews and photos come live from our /api/ta proxy (Supabase Edge Function `tripadvisor`).
// Tripadvisor's terms: nothing but the Location ID may be stored, review text must arrive by a script call to a path
// our robots.txt disallows, and the name, review count and photos must link back to Tripadvisor.
const TA_API = import.meta.env.VITE_TA_API || '/api/ta';
const TA_TRUNCATE = 280;

async function ensureTripadvisor(h) {
  const key = `${h.id}:${getLang()}`;
  if (!h.tripadvisor_location_id || state.ta.key === key) return;
  state.ta = { key, status: 'loading', data: null };
  let next;
  try {
    const res = await fetch(`${TA_API}/hotel/${encodeURIComponent(h.id)}?lang=${getLang()}`, { headers: { Accept: 'application/json' } });
    const body = await res.json().catch(() => null);
    next = res.ok && body?.location ? { status: 'ready', data: body } : { status: 'hidden', data: null };
    if (!res.ok) console.info('Tripadvisor block hidden:', res.status, body?.error);
  } catch (e) {
    console.info('Tripadvisor block hidden:', e.message);
    next = { status: 'hidden', data: null };
  }
  if (state.ta.key !== key) return; // the person moved on
  state.ta = { key, ...next };
  if (currentRoute().name === 'hotel') render();
}

const taLink = (url, html, cls = '') =>
  safeUrl(url) ? `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener nofollow">${html}</a>` : html;

function taSection(h) {
  if (!h.tripadvisor_location_id || state.ta.key !== `${h.id}:${getLang()}`) return '';
  if (state.ta.status === 'loading') {
    return `<section class="ta" aria-busy="true"><h2>${t('taHeading')}</h2><p class="muted small">${t('taLoading')}</p><div class="sk-line w60"></div></section>`;
  }
  if (state.ta.status !== 'ready') return '';
  const { location: loc, reviews = [], photos = [] } = state.ta.data;
  const links = loc.links || {};
  const ratingImg = (url, rating) =>
    safeUrl(url) ? `<img class="ta-bubbles" src="${esc(url)}" alt="${esc(t('taRatingOf', rating))}" height="20">` : `<strong>${esc(t('taRatingOf', rating))}</strong>`;
  const trip = t('taTrip');
  return `
    <section class="ta" aria-labelledby="ta-h">
      <h2 id="ta-h">${t('taHeading')}</h2>
      <div class="ta-summary">
        <div>
          ${loc.name ? `<p class="ta-name">${taLink(links.main, `<span dir="auto">${esc(loc.name)}</span>`)}</p>` : ''}
          <div class="ta-score">
            ${loc.rating != null ? `<span class="ta-rating" aria-label="${esc(t('taRatingOf', loc.rating))}">${esc(Number(loc.rating).toFixed(1))}</span>${safeUrl(loc.rating_icon_url) ? `<img class="ta-bubbles" src="${esc(loc.rating_icon_url)}" alt="" height="20">` : ''}` : ''}
            ${taLink(links.main, esc(t('taBasedOn', Number(loc.review_count || 0).toLocaleString(locale()))), 'small')}
          </div>
          ${loc.ranking ? `<p class="muted small" dir="auto">${esc(loc.ranking)}</p>` : ''}
        </div>
        ${taLink(links.write_review, `${icon('star')}<span>${t('taWriteReview')}</span>`, 'btn btn-secondary')}
      </div>
      ${(loc.subratings || []).length ? `<ul class="ta-subratings">${loc.subratings.map((s) => `
        <li><span dir="auto">${esc(s.name)}</span><span class="ta-bar" aria-hidden="true"><span style="inline-size:${Math.max(0, Math.min(100, Number(s.rating) * 20))}%"></span></span><strong>${esc(Number(s.rating).toFixed(1))}</strong></li>`).join('')}</ul>` : ''}
      ${photos.length ? `
        <h3 class="small-heading">${t('taPhotosHeading')}</h3>
        <ul class="ta-photos">${photos.map((p) => `<li>${taLink(links.photos || links.main, `<img src="${esc(p.url)}" alt="${esc(p.caption)}" loading="lazy" width="240" height="160">`)}</li>`).join('')}</ul>
        ${taLink(links.photos, `${t('taSeeAllPhotos')}${icon('external-link')}`, 'with-icon small')}` : ''}
      ${reviews.length ? `<ul class="review-list ta-reviews">${reviews.map((r) => {
        const long = (r.text || '').length > TA_TRUNCATE;
        const text = long ? `${r.text.slice(0, TA_TRUNCATE).trimEnd()}…` : r.text || '';
        return `
        <li class="review">
          <div class="ta-user">
            ${safeUrl(r.user?.avatar_url) ? `<img class="ta-avatar" src="${esc(r.user.avatar_url)}" alt="" width="32" height="32" loading="lazy">` : `<span class="ta-avatar">${icon('user')}</span>`}
            <span dir="auto">${esc(r.user?.name || '')}</span>
            ${trip[r.trip_type] ? `<span class="muted small">· ${esc(trip[r.trip_type])}</span>` : ''}
          </div>
          <div class="card-meta">${ratingImg(r.rating_icon_url, r.rating)}${r.published ? `<span class="muted small">${fmtDate(String(r.published).slice(0, 10))}</span>` : ''}</div>
          ${r.title ? `<strong dir="auto">${esc(r.title)}</strong>` : ''}
          ${text ? `<p class="readable" dir="auto">${esc(text)}</p>` : ''}
          ${long ? taLink(r.url, t('taReadMore'), 'small') : ''}
        </li>`;
      }).join('')}</ul>` : ''}
      <p class="ta-foot">
        ${taLink(links.main, `${t('taMoreReviews')}${icon('external-link')}`, 'with-icon')}
        <span class="ta-attrib muted small">Tripadvisor</span>
      </p>
    </section>`;
}

// ─── Weather (Open-Meteo, free, no key) ──────────────────────────────────────
// The browser asks Open-Meteo directly. It forecasts about 16 days ahead, so we only ask for the nights of the
// stay that fall inside that window. Open-Meteo's licence (CC BY 4.0) asks for the credit link under the forecast.
const FORECAST_DAYS = 16;
// WMO weather codes grouped into the few kinds we show.
function weatherKind(code) {
  if (code === 0) return ['clear', 'sun'];
  if (code <= 2) return ['partly', 'cloud-sun'];
  if (code === 3) return ['cloudy', 'cloud'];
  if (code === 45 || code === 48) return ['fog', 'cloud-fog'];
  if (code >= 51 && code <= 57) return ['drizzle', 'cloud-drizzle'];
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return ['rain', 'cloud-rain'];
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['snow', 'cloud-snow'];
  if (code >= 95) return ['storm', 'cloud-lightning'];
  return ['cloudy', 'cloud'];
}

function weatherWindow() {
  const s = state.search;
  if (validateSearch(s)) return null;
  const lastNight = addDays(s.checkOut, -1);
  const start = s.checkIn < todayISO() ? todayISO() : s.checkIn;
  const limit = addDays(todayISO(), FORECAST_DAYS - 1);
  const end = lastNight < limit ? lastNight : limit;
  return { start, end, far: start > end, partial: lastNight > limit };
}

async function ensureWeather(h) {
  if (!hasCoords(h)) return;
  const win = weatherWindow();
  if (!win) return;
  const key = `${h.id}:${win.start}:${win.end}`;
  if (state.weather.key === key) return;
  if (win.far) {
    state.weather = { key, status: 'far', days: [], partial: false };
    queueMicrotask(render); // we're inside render(); draw the note right after it finishes
    return;
  }
  state.weather = { key, status: 'loading', days: [], partial: win.partial };
  let next;
  try {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: h.latitude, longitude: h.longitude, timezone: 'auto', start_date: win.start, end_date: win.end,
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    });
    const res = await fetch(url);
    const body = await res.json();
    if (!res.ok || body.error || !body.daily?.time) throw new Error(body.reason || `HTTP ${res.status}`);
    const d = body.daily;
    const days = d.time.map((date, i) => ({
      date, code: d.weather_code[i], hi: d.temperature_2m_max[i], lo: d.temperature_2m_min[i], rain: d.precipitation_probability_max?.[i],
    })).filter((x) => x.hi != null && x.lo != null);
    next = days.length ? { status: 'ready', days } : { status: 'hidden', days: [] };
  } catch (e) {
    console.info('Weather hidden:', e.message);
    next = { status: 'hidden', days: [] };
  }
  if (state.weather.key !== key) return; // dates or page changed meanwhile
  state.weather = { ...state.weather, ...next };
  if (currentRoute().name === 'hotel') render();
}

function weatherSection(h) {
  if (!hasCoords(h) || !weatherWindow()) return '';
  const w = state.weather;
  let body;
  if (w.status === 'far') body = `<p class="muted">${icon('info')}${t('weatherFar')}</p>`;
  else if (w.status === 'loading') body = `<p class="muted small" role="status">${t('weatherLoading')}</p><div class="sk-line w60"></div>`;
  else if (w.status === 'ready') {
    const dayName = (iso) => new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`));
    body = `
      <ul class="wx-days">${w.days.map((d) => {
        const [kind, ic] = weatherKind(d.code);
        const num = (n) => new Intl.NumberFormat(locale()).format(Math.round(n));
        const hi = num(d.hi), lo = num(d.lo);
        const rain = d.rain != null ? new Intl.NumberFormat(locale(), { style: 'percent' }).format(d.rain / 100) : null;
        return `<li class="wx-day">
          <span class="small">${dayName(d.date)}</span>
          ${icon(ic, 'wx-icon')}
          <span class="small">${t('wx')[kind]}</span>
          <span><strong aria-hidden="true">${hi}°</strong> <span class="muted" aria-hidden="true">${lo}°</span><span class="sr-only">${t('weatherTemps', hi, lo)}</span></span>
          ${rain ? `<span class="muted small with-icon" title="${esc(t('weatherRain', rain))}">${icon('droplets')}<span aria-hidden="true">${rain}</span><span class="sr-only">${t('weatherRain', rain)}</span></span>` : ''}
        </li>`;
      }).join('')}</ul>
      ${w.partial ? `<p class="muted small">${t('weatherPartial')}</p>` : ''}
      <p class="muted small"><a href="https://open-meteo.com/" target="_blank" rel="noopener">${t('weatherSource')}</a></p>`;
  } else return '';
  return `<section class="wx" aria-labelledby="wx-h"><h2 id="wx-h">${t('weatherHeading')}</h2>${body}</section>`;
}

// ─── Destinations (photos from Unsplash via /api/photos) ──────────────────────
const PHOTOS_API = import.meta.env.VITE_PHOTOS_API || '/api/photos';
async function loadCityPhotos() {
  if (state.cityPhotos.status !== 'idle') return;
  state.cityPhotos = { status: 'loading', photos: {} };
  try {
    const res = await fetch(PHOTOS_API, { headers: { Accept: 'application/json' } });
    const body = await res.json().catch(() => null);
    state.cityPhotos = res.ok && body?.photos ? { status: 'ready', photos: body.photos } : { status: 'none', photos: {} };
    if (!res.ok) console.info('City photos off:', res.status, body?.error);
  } catch (e) {
    console.info('City photos off:', e.message);
    state.cityPhotos = { status: 'none', photos: {} };
  }
  if (currentRoute().name === 'home') render();
}

const DESTINATION_COUNT = 10;
const cityName = (c) => t('cityNames')[c] || c;
// City and country in the interface language: Arabic names come from the database (city_ar, country_ar).
const placeCity = (x) => (getLang() === 'ar' && x.city_ar) || cityName(x.city);
const placeCountry = (x) => (getLang() === 'ar' && x.country_ar) || x.country;
const placeLine = (x, address) => {
  // Imported addresses end with the English city name; drop it so the city isn't shown twice.
  const city = (x.city || '').toLowerCase();
  const addr = (address || '').split(',').map((p) => p.trim()).filter((p) => p && p.toLowerCase() !== city).join(', ');
  return [addr, placeCity(x), placeCountry(x)].filter(Boolean).join(getLang() === 'ar' ? '، ' : ', ');
};
function destinationsHtml() {
  if (state.catalogStatus !== 'ready') return '';
  const cities = state.cities.slice(0, DESTINATION_COUNT).map((c) => [c.city, c.hotels, c]);
  if (cities.length < 2) return '';
  return `
    <section class="destinations" aria-labelledby="dest-h">
      <h2 id="dest-h">${t('destinations')}</h2>
      <p class="muted">${t('destinationsText')}</p>
      <ul class="dest-grid">${cities.map(([city, n, row]) => {
        const p = state.cityPhotos.photos[city];
        const img = p && safeUrl(p.url)
          ? `<img src="${esc(p.url)}" alt="${esc(p.alt)}" loading="lazy" width="800" height="533" style="background:${esc(/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#ccc')}">`
          : `<div class="dest-fallback">${icon('map-pin')}</div>`;
        return `<li class="dest-card">
          <button type="button" class="dest-btn" data-action="pick-city" data-city="${esc(city)}" aria-pressed="${state.search.q === city}">
            ${img}
            <span class="dest-label"><strong>${esc(placeCity(row))}</strong><span class="small">${t('hotelsInCity', n)}</span></span>
          </button>
          ${p && safeUrl(p.by_url) ? `<p class="dest-credit">${t('photoBy')} <a href="${esc(p.by_url)}" target="_blank" rel="noopener">${esc(p.by)}</a> ${t('photoOn')} <a href="${esc(p.unsplash_url)}" target="_blank" rel="noopener">Unsplash</a></p>` : ''}
        </li>`;
      }).join('')}</ul>
    </section>`;
}

// ─── Data ─────────────────────────────────────────────────────────────────────
const HOTEL_SELECT = `
  id, slug, name, description, address, city, city_ar, country, country_ar, star_rating, check_in_time, check_out_time, currency, tripadvisor_location_id, latitude, longitude, is_sample,
  hotel_images ( url, caption, sort_order, room_type_id, author, license, license_url, source_url, source ),
  hotel_amenities ( amenities ( code, name ) ),
  reviews ( id, rating, title, body, created_at ),
  room_types (
    id, name, description, max_adults, max_children, bed_configuration, size_sqm,
    room_type_amenities ( amenities ( code, name ) ),
    rate_plans ( id, name, price_per_night, breakfast_included, is_refundable, free_cancellation_hours, source, external_booking_url, is_active )
  )`;

const PAGE_SIZE = 20;
const hotelBySlug = (slug) => [...state.hotelCache.values()].find((h) => h.slug === slug);

// Cities with hotels (for Destinations and the destination suggestions). Small: one row per city.
async function loadCatalog() {
  state.catalogStatus = 'loading';
  const { data, error } = await db.from('hotel_city_counts').select('city, city_ar, country, country_ar, hotels')
    .order('hotels', { ascending: false }).order('city').limit(300);
  if (error) {
    console.error(error);
    state.catalogStatus = 'error';
  } else {
    state.cities = data || [];
    state.catalogStatus = 'ready';
  }
  render();
}

// Loads full rows for hotels we are about to show and haven't loaded yet.
const pendingIds = new Set();
async function ensureHotels(ids) {
  const missing = [...new Set(ids)].filter((id) => id && !state.hotelCache.has(id) && !pendingIds.has(id));
  if (!missing.length) return false;
  missing.forEach((id) => pendingIds.add(id));
  const { data, error } = await db.from('hotels').select(HOTEL_SELECT).in('id', missing).eq('is_published', true);
  missing.forEach((id) => pendingIds.delete(id));
  if (error) { console.error(error); return false; }
  (data || []).forEach((h) => state.hotelCache.set(h.id, h));
  return true;
}

// The hotel page can be opened straight from a link, before any search has loaded that hotel.
const pendingSlugs = new Set();
async function ensureHotelBySlug(slug) {
  if (hotelBySlug(slug) || state.missingSlugs.has(slug) || pendingSlugs.has(slug)) return;
  pendingSlugs.add(slug);
  const { data, error } = await db.from('hotels').select(HOTEL_SELECT).eq('slug', slug).eq('is_published', true).maybeSingle();
  pendingSlugs.delete(slug);
  if (error) console.error(error);
  if (data) state.hotelCache.set(data.id, data);
  else if (!error) state.missingSlugs.add(slug);
  render();
}

// Server-side search: the database filters, sorts and pages, and sends back PAGE_SIZE hotels at a time.
let searchRequest = 0;
async function runSearch({ append = false } = {}) {
  const s = state.search;
  if (validateSearch(s)) return;
  const requestId = ++searchRequest;
  const keep = append ? state.results.items : [];
  state.results = { ...state.results, status: 'loading', items: keep, total: append ? state.results.total : 0 };
  updateResults();
  const q = (s.q || '').trim();
  const { data, error } = await db.rpc('search_hotels', {
    p_check_in: s.checkIn,
    p_check_out: s.checkOut,
    p_adults: s.adults,
    p_children: s.children,
    p_rooms: s.rooms,
    p_terms: q ? [q, CITY_ALIASES[q]].filter(Boolean) : null,
    p_filter: state.filter,
    p_sort: state.sort,
    p_limit: PAGE_SIZE,
    p_offset: keep.length,
  });
  if (requestId !== searchRequest) return; // a newer search replaced this one
  if (error) {
    console.error(error);
    state.results = { ...state.results, status: 'error' };
    updateResults();
    return;
  }
  await ensureHotels(data.map((r) => r.hotel_id));
  if (requestId !== searchRequest) return;
  const items = keep.concat(data.filter((r) => state.hotelCache.has(r.hotel_id)).map((r) => ({ id: r.hotel_id, best: r.best_offer })));
  state.results = { status: 'ready', items, total: data.length ? Number(data[0].total_count) : (append ? state.results.total : 0) };
  updateResults();
}

// Redraws only the results list, so typing in the destination box keeps its focus.
function updateResults() {
  const el = document.getElementById('results');
  if (!el) return;
  el.innerHTML = resultsHtml();
  createIcons({ icons: ICONS, attrs: { 'stroke-width': 1.75 } });
}

let typingTimer;
function searchSoon() {
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => runSearch(), 300);
}

let availabilityRequest = 0;
async function loadAvailability() {
  const s = state.search;
  const problem = validateSearch(s);
  if (problem) {
    state.availabilityError = problem;
    state.availabilityStatus = 'invalid';
    render();
    return;
  }
  const requestId = ++availabilityRequest;
  runSearch();
  state.availabilityStatus = 'loading';
  state.availabilityError = null;
  render();
  const { data, error } = await db.rpc('search_available_rooms', {
    p_check_in: s.checkIn,
    p_check_out: s.checkOut,
    p_city: null,
    p_adults: s.adults,
    p_children: s.children,
    p_rooms: s.rooms,
  });
  if (requestId !== availabilityRequest) return; // a newer search replaced this one
  if (error) {
    console.error(error);
    state.availabilityStatus = 'error';
    state.availabilityError = errorText(error);
  } else {
    state.availability = data || [];
    state.availabilityStatus = 'ready';
  }
  render();
}

async function loadUserData() {
  const user = state.session?.user || null;
  state.user = user;
  if (!user) {
    state.profile = null;
    state.favorites = new Set();
    state.bookings = [];
    state.bookingsStatus = 'idle';
    render();
    return;
  }
  const [profileRes, favRes] = await Promise.all([
    db.from('profiles').select('id, full_name, phone').eq('id', user.id).maybeSingle(),
    db.from('favorites').select('hotel_id').eq('user_id', user.id),
  ]);
  if (profileRes.error) console.error(profileRes.error);
  if (favRes.error) console.error(favRes.error);
  state.profile = profileRes.data || { id: user.id, full_name: user.user_metadata?.full_name || '', phone: '' };
  state.favorites = new Set((favRes.data || []).map((f) => f.hotel_id));
  render();
  if (currentRoute().name === 'account') loadBookings();
}

async function loadBookings() {
  if (!state.user) return;
  state.bookingsStatus = 'loading';
  render();
  const { data, error } = await db
    .from('bookings')
    .select(`id, check_in, check_out, adults, children, rooms, total_price, nightly_price, currency, status, guest_name,
             special_requests, created_at, hotel_id,
             hotels ( name, slug, city, country ), room_types ( name ), rate_plans ( name, is_refundable, breakfast_included ),
             reviews ( id, rating )`)
    .eq('user_id', state.user.id)
    .order('check_in', { ascending: false });
  if (error) {
    console.error(error);
    state.bookingsStatus = 'error';
  } else {
    state.bookings = data || [];
    state.bookingsStatus = 'ready';
  }
  render();
}

// ─── Routing ──────────────────────────────────────────────────────────────────
function currentRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [path, query = ''] = hash.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(query);
  if (parts[0] === 'hotel' && parts[1]) return { name: 'hotel', slug: decodeURIComponent(parts[1]), params };
  if (parts[0] === 'account') return { name: 'account', params };
  if (parts[0] === 'signin') return { name: 'signin', params };
  if (parts[0] === 'compare') return { name: 'compare', params };
  return { name: 'home', params };
}
const go = (hash) => {
  if (location.hash === hash) render();
  else location.hash = hash;
};

// ─── Views ────────────────────────────────────────────────────────────────────
function searchForm({ compact = false } = {}) {
  const s = state.search;
  const counter = (name, label, min, max, value) => `
    <div class="field">
      <label for="f-${name}">${t(label)}</label>
      <select id="f-${name}" name="${name}">
        ${Array.from({ length: max - min + 1 }, (_, i) => i + min).map((n) => `<option value="${n}" ${n === value ? 'selected' : ''}>${n}</option>`).join('')}
      </select>
    </div>`;
  return `
    <form class="search-form ${compact ? 'compact' : ''}" data-form="search" novalidate>
      ${compact ? '' : `
      <div class="field field-grow">
        <label for="f-q">${t('destination')}</label>
        <input id="f-q" name="q" type="search" value="${esc(s.q)}" placeholder="${t('destinationPlaceholder')}" list="cityList" autocomplete="off">
        <datalist id="cityList">${state.cities.map(placeCity).filter((c, i, a) => a.indexOf(c) === i).map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      </div>`}
      <div class="field">
        <label for="f-in">${t('checkIn')}</label>
        <input id="f-in" name="checkIn" type="date" required min="${todayISO()}" value="${esc(s.checkIn)}">
      </div>
      <div class="field">
        <label for="f-out">${t('checkOut')}</label>
        <input id="f-out" name="checkOut" type="date" required min="${addDays(s.checkIn || todayISO(), 1)}" value="${esc(s.checkOut)}">
      </div>
      ${counter('adults', 'adults', 1, 8, s.adults)}
      ${counter('children', 'children', 0, 6, s.children)}
      ${counter('rooms', 'rooms', 1, 4, s.rooms)}
      <button class="btn btn-primary btn-search" type="submit">${icon('search')}<span>${compact ? t('updateDates') : t('search')}</span></button>
      ${state.availabilityStatus === 'invalid' ? `<p class="form-error" role="alert">${icon('circle-alert')}${esc(state.availabilityError)}</p>` : ''}
    </form>`;
}

function hotelCard({ h, best }) {
  const img = hotelImages(h)[0];
  const fav = state.favorites.has(h.id);
  const inCompare = state.compare.includes(h.id);
  const rating = ratingOf(h);
  const nights = best ? Number(best.nights) : 0;
  return `
    <article class="card hotel-card">
      <div class="card-media">
        ${img ? `<img src="${esc(img.url)}" alt="${esc(h.name)}" loading="lazy" width="600" height="400">${imageCredit(img, { short: true })}` : `<div class="media-fallback">${icon('hotel')}</div>`}
        <button class="icon-btn fav-btn ${fav ? 'is-on' : ''}" type="button" data-action="toggle-fav" data-id="${h.id}"
          aria-pressed="${fav}" aria-label="${fav ? t('removeFavorite') : t('saveFavorite')}">${icon('heart')}</button>
      </div>
      <div class="card-body">
        <div class="card-meta">${stars(h.star_rating)}${rating ? `<span class="muted">${rating.avg.toFixed(1)} · ${t('reviewCount', rating.count)}</span>` : ''}</div>
        <h3 class="card-title"><a href="#/hotel/${encodeURIComponent(h.slug)}">${esc(h.name)}</a></h3>
        <p class="muted with-icon">${icon('map-pin')}<span dir="auto">${esc(placeLine(h))}</span></p>
        <ul class="chip-list">${hotelAmenities(h).slice(0, 3).map(amenityChip).join('')}</ul>
        <div class="card-foot">
          ${best ? `<div class="price">
            <span class="muted small">${t('from')}</span>
            <strong>${money(best.nightly_price, best.currency)}</strong> <span class="muted small">${t('perNight')}</span>
            ${approx(best.nightly_price, best.currency)}
            <div class="muted small">${t('totalFor', money(best.total_price, best.currency), t('nights', nights))}</div>
          </div>` : `<div class="price"><span class="badge">${icon('info')}${t('infoOnly')}</span><div class="muted small">${t('infoOnlyCard')}</div></div>`}
          <div class="card-actions">
            <button class="btn btn-ghost ${inCompare ? 'is-on' : ''}" type="button" data-action="toggle-compare" data-id="${h.id}" aria-pressed="${inCompare}">
              ${icon(inCompare ? 'check' : 'scale')}<span>${inCompare ? t('comparing') : t('compare')}</span></button>
            <a class="btn btn-secondary" href="#/hotel/${encodeURIComponent(h.slug)}">${best ? t('viewRooms') : t('viewDetails')}</a>
          </div>
        </div>
      </div>
    </article>`;
}

function skeletonCards(n = 6) {
  return Array.from({ length: n }, () => `
    <div class="card hotel-card skeleton" aria-hidden="true">
      <div class="card-media sk-block"></div>
      <div class="card-body"><div class="sk-line w40"></div><div class="sk-line w80"></div><div class="sk-line w60"></div><div class="sk-line w50"></div></div>
    </div>`).join('');
}

function emptyState(iconName, title, text, actionHtml = '') {
  return `<div class="empty">${icon(iconName, 'icon-lg')}<h3>${title}</h3><p class="muted">${text}</p>${actionHtml}</div>`;
}

const FILTERS = [
  ['all', 'filterAll'], ['pool', 'filterPool'], ['beach', 'filterBeach'], ['breakfast', 'filterBreakfast'],
  ['free-cancel', 'filterFreeCancel'], ['stars', 'filterStars'],
];

function resultsHtml() {
  const r = state.results;
  if (r.status === 'error' || state.availabilityStatus === 'error') {
    return emptyState('circle-alert', t('loadErrorTitle'), state.availabilityError || t('loadErrorText'),
      `<button class="btn btn-secondary" type="button" data-action="retry">${t('retry')}</button>`);
  }
  if (state.availabilityStatus === 'invalid') return '';
  if ((r.status === 'loading' || r.status === 'idle') && !r.items.length) {
    return `<p class="sr-only" role="status">${t('loadingHotels')}</p><div class="grid">${skeletonCards()}</div>`;
  }
  const list = r.items.map(({ id, best }) => ({ h: state.hotelCache.get(id), best })).filter((x) => x.h);
  const more = r.total - list.length;
  return list.length
    ? `<p class="results-count" role="status">${t('resultsCount', r.total)} · ${t('nights', nightsBetween(state.search.checkIn, state.search.checkOut))}</p>
       <div class="grid">${list.map(hotelCard).join('')}</div>
       ${more > 0 ? `<div class="load-more">
         <p class="muted small">${t('shownOf', list.length, r.total)}</p>
         <button class="btn btn-secondary" type="button" data-action="more-results" ${r.status === 'loading' ? 'disabled aria-busy="true"' : ''}>
           ${r.status === 'loading' ? t('working') : t('showMore', Math.min(more, PAGE_SIZE))}</button>
       </div>` : ''}`
    : emptyState('search', t('noResultsTitle'), t('noResultsText'),
        `<button class="btn btn-secondary" type="button" data-action="clear-filters">${t('clearFilters')}</button>`);
}

function viewHome() {
  return `
    <section class="hero">
      <h1>${t('heroTitle')}</h1>
      <p class="lead muted">${t('heroText')}</p>
      ${searchForm()}
    </section>
    ${destinationsHtml()}
    <section class="results" aria-labelledby="results-h">
      <h2 id="results-h" class="sr-only">${t('filters')}</h2>
      <div class="toolbar">
        <div class="filter-chips" role="group" aria-label="${t('filters')}">
          ${FILTERS.map(([key, label]) => `<button type="button" class="chip ${state.filter === key ? 'is-on' : ''}" data-action="filter" data-filter="${key}" aria-pressed="${state.filter === key}">${t(label)}</button>`).join('')}
        </div>
        <div class="field field-inline">
          <label for="sort">${t('sortBy')}</label>
          <select id="sort" data-action="sort">
            ${[['price-asc', 'sortPriceAsc'], ['price-desc', 'sortPriceDesc'], ['stars', 'sortStars']].map(([v, l]) => `<option value="${v}" ${state.sort === v ? 'selected' : ''}>${t(l)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div id="results">${resultsHtml()}</div>
    </section>`;
}

// Hotels imported from OpenStreetMap (supabase/seed_osm_hotels.sql) carry a fixed English description naming their OSM
// element. Show a translated line with a link to that element instead.
const OSM_DESC = /^Listed from OpenStreetMap \((node|way|relation)\/(\d+)\)/;
function aboutSection(h) {
  if (!h.description) return '';
  const m = OSM_DESC.exec(h.description);
  const body = m
    ? `${esc(t('osmListed'))} <a href="https://www.openstreetmap.org/${m[1]}/${m[2]}" target="_blank" rel="noopener">${esc(t('osmView'))}</a>`
    : esc(h.description);
  return `<section><h2>${t('aboutHotel')}</h2><p class="readable" dir="auto">${body}</p></section>`;
}

function planBadges(plan) {
  return `
    <ul class="badge-list">
      <li class="badge">${icon(plan.breakfast_included ? 'coffee' : 'bed-double')}${plan.breakfast_included ? t('breakfastIncluded') : t('roomOnly')}</li>
      <li class="badge ${plan.is_refundable ? 'badge-success' : ''}">${icon(plan.is_refundable ? 'circle-check' : 'info')}${plan.is_refundable ? t('freeCancellation', plan.free_cancellation_hours) : t('nonRefundable')}</li>
    </ul>`;
}

function bookingForm(h, room, offer) {
  const user = state.user;
  return `
    <form class="booking-form" data-form="booking" data-plan="${offer.rate_plan_id}" novalidate>
      <h4>${t('bookingTitle')}</h4>
      <p class="muted">${esc(h.name)} · ${esc(room.name)} · ${esc(offer.rate_plan_name)}<br>
        ${fmtDate(state.search.checkIn)} – ${fmtDate(state.search.checkOut)} · ${t('nights', Number(offer.nights))} · ${t('guests', state.search.adults, state.search.children)}</p>
      <div class="form-grid">
        <div class="field"><label for="b-name">${t('guestName')}</label>
          <input id="b-name" name="guest_name" required autocomplete="name" value="${esc(state.profile?.full_name || user?.user_metadata?.full_name || '')}"></div>
        <div class="field"><label for="b-email">${t('guestEmail')}</label>
          <input id="b-email" name="guest_email" type="email" required autocomplete="email" value="${esc(user?.email || '')}"></div>
        <div class="field field-full"><label for="b-req">${t('specialRequests')}</label>
          <textarea id="b-req" name="special_requests" rows="2" maxlength="500" aria-describedby="b-req-help"></textarea>
          <p class="help" id="b-req-help">${t('specialRequestsHelp')}</p></div>
      </div>
      ${state.bookingError ? `<p class="form-error" role="alert">${icon('circle-alert')}${esc(state.bookingError)}</p>` : ''}
      <div class="form-actions">
        <button class="btn btn-primary" type="submit"><span>${t('confirmBooking')} · ${money(offer.total_price, offer.currency)}</span></button>
        <button class="btn btn-ghost" type="button" data-action="close-booking">${t('cancel')}</button>
      </div>
    </form>`;
}

function roomCard(h, room) {
  const plans = (room.rate_plans || []).filter((p) => p.is_active).sort((a, b) => a.price_per_night - b.price_per_night);
  if (!plans.length) return '';
  const offers = offersFor(h.id);
  const s = state.search;
  const fits = room.max_adults * s.rooms >= s.adults && (room.max_adults + room.max_children) * s.rooms >= s.adults + s.children;
  const img = roomImage(h, room.id);
  return `
    <article class="card room-card">
      <div class="room-head">
        ${img ? `<img src="${esc(img)}" alt="${esc(room.name)}" loading="lazy" width="320" height="213">` : ''}
        <div>
          <h3>${esc(room.name)}</h3>
          ${room.description ? `<p class="muted" dir="auto">${esc(room.description)}</p>` : ''}
          <ul class="facts">
            <li>${icon('users')}${t('sleeps', room.max_adults, room.max_children)}</li>
            ${room.bed_configuration ? `<li>${icon('bed-double')}${esc(room.bed_configuration)}</li>` : ''}
            ${room.size_sqm ? `<li>${icon('ruler')}${t('sqm', Number(room.size_sqm))}</li>` : ''}
          </ul>
          <ul class="chip-list">${roomAmenities(room).map(amenityChip).join('')}</ul>
        </div>
      </div>
      <ul class="plan-list">
        ${plans.map((plan) => {
          const offer = offers.find((o) => o.rate_plan_id === plan.id);
          let action;
          if (offer && isPartner(plan)) {
            action = `<a class="btn btn-secondary" href="${esc(safeUrl(plan.external_booking_url))}" target="_blank" rel="noopener noreferrer">${t('bookOnPartner', esc(plan.source))}${icon('external-link', 'flip-rtl')}</a>
                      <p class="help">${t('partnerNote')}</p>`;
          } else if (offer) {
            action = `<button class="btn btn-primary" type="button" data-action="book" data-plan="${plan.id}">${t('book')}</button>
                      ${offer.rooms_left <= 3 ? `<p class="help warn">${t('onlyLeft', offer.rooms_left)}</p>` : ''}`;
          } else {
            action = `<p class="help">${fits ? t('notAvailable') : t('tooManyGuests')}</p>`;
          }
          return `
            <li class="plan ${offer ? '' : 'is-unavailable'}">
              <div class="plan-info"><strong>${esc(plan.name)}</strong>${planBadges(plan)}</div>
              <div class="plan-price">
                <strong>${money(plan.price_per_night, h.currency)}</strong> <span class="muted small">${t('perNight')}</span>
                ${approx(plan.price_per_night, h.currency)}
                ${offer ? `<div class="muted small">${t('totalFor', money(offer.total_price, offer.currency), t('nights', Number(offer.nights)))}</div>` : ''}
              </div>
              <div class="plan-action">${action}</div>
              ${offer && state.bookingPlanId === plan.id ? `<div class="plan-booking">${bookingForm(h, room, offer)}</div>` : ''}
            </li>`;
        }).join('')}
      </ul>
    </article>`;
}

function viewHotel(slug) {
  const h = hotelBySlug(slug);
  if (!h && !state.missingSlugs.has(slug)) {
    ensureHotelBySlug(slug);
    return `<div class="detail-skeleton">${skeletonCards(1)}</div>`;
  }
  if (!h) return emptyState('hotel', t('hotelNotFound'), t('hotelNotFoundText'), `<a class="btn btn-secondary" href="#/">${t('backHome')}</a>`);
  const imgs = hotelImages(h);
  const rating = ratingOf(h);
  const fav = state.favorites.has(h.id);
  const reviews = [...(h.reviews || [])].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const infoOnly = isInfoOnly(h);
  const taMain = state.ta.key === `${h.id}:${getLang()}` && state.ta.status === 'ready' ? state.ta.data.location.links?.main : '';
  let rooms;
  if (state.availabilityStatus === 'loading') rooms = `<div class="sk-line w60"></div><div class="card skeleton sk-room"></div>`;
  else if (state.availabilityStatus === 'error') rooms = `<p class="form-error" role="alert">${icon('circle-alert')}${esc(state.availabilityError)}</p>`;
  else if (state.availabilityStatus === 'invalid') rooms = '';
  else {
    const minPrice = (r) => Math.min(...(r.rate_plans || []).filter((p) => p.is_active).map((p) => Number(p.price_per_night)), Infinity);
    rooms = [...(h.room_types || [])].sort((a, b) => minPrice(a) - minPrice(b)).map((r) => roomCard(h, r)).join('');
    if (!offersFor(h.id).length) rooms = `<p class="notice">${icon('info')}${t('soldOut')}</p>${rooms}`;
  }
  return `
    <a class="back-link" href="#/">${icon('arrow-left', 'flip-rtl')}${t('back')}</a>
    <section class="detail-head">
      <div>
        <div class="card-meta">${stars(h.star_rating)}${rating ? `<span class="muted">${rating.avg.toFixed(1)} · ${t('reviewCount', rating.count)}</span>` : ''}</div>
        <h1>${esc(h.name)}</h1>
        <p class="muted with-icon">${icon('map-pin')}<span dir="auto">${esc(placeLine(h, h.address))}</span></p>
      </div>
      <button class="btn btn-secondary ${fav ? 'is-on' : ''}" type="button" data-action="toggle-fav" data-id="${h.id}" aria-pressed="${fav}">
        ${icon('heart', fav ? 'filled' : '')}<span>${fav ? t('removeFavorite') : t('saveFavorite')}</span></button>
    </section>
    ${imgs.length ? `<div class="gallery ${imgs.length === 1 ? 'gallery-single' : ''}">${imgs.slice(0, 3).map((i, n) => `<img src="${esc(i.url)}" alt="${n === 0 ? esc(h.name) : ''}" ${n ? 'loading="lazy"' : ''} width="800" height="533">`).join('')}</div>
      ${imgs.slice(0, 3).some((i) => i.source) ? `<ul class="gallery-credits muted small">${imgs.slice(0, 3).map((i) => imageCredit(i)).join('')}</ul>` : ''}` : ''}
    <div class="detail-layout">
      <div class="detail-main">
        ${aboutSection(h)}
        ${hotelAmenities(h).length || !infoOnly ? `<section>
          <h2>${t('amenities')}</h2>
          ${hotelAmenities(h).length ? `<ul class="chip-list">${hotelAmenities(h).map(amenityChip).join('')}</ul>` : ''}
          ${infoOnly ? '' : `<ul class="facts"><li>${icon('calendar')}${t('checkInFrom', fmtTime(h.check_in_time))}</li><li>${icon('calendar')}${t('checkOutUntil', fmtTime(h.check_out_time))}</li></ul>`}
        </section>` : ''}
        ${hasCoords(h) ? `
        <section aria-labelledby="map-h">
          <h2 id="map-h">${t('location')}</h2>
          <div id="hotel-map" class="hotel-map" dir="ltr" role="region" aria-label="${esc(t('mapLabel', h.name))}"
            data-lat="${Number(h.latitude)}" data-lng="${Number(h.longitude)}" data-label="${esc(h.name)}" data-approx="${h.is_sample ? '1' : ''}"></div>
          ${h.is_sample
            ? `<p class="muted small with-icon">${icon('info')}${t('approxArea')}</p>`
            : `<a class="with-icon small" href="https://www.openstreetmap.org/?mlat=${Number(h.latitude)}&amp;mlon=${Number(h.longitude)}#map=17/${Number(h.latitude)}/${Number(h.longitude)}" target="_blank" rel="noopener">${t('openBigMap')}${icon('external-link')}</a>`}
        </section>` : ''}
        ${weatherSection(h)}
        ${infoOnly ? `
        <section class="info-only" aria-labelledby="rooms-h">
          <h2 id="rooms-h">${t('infoOnlyTitle')}</h2>
          <p class="notice">${icon('info')}${t('infoOnlyText')}</p>
          ${safeUrl(taMain) ? `<a class="btn btn-secondary" href="${esc(taMain)}" target="_blank" rel="noopener nofollow">${t('checkRates')}${icon('external-link')}</a>` : ''}
        </section>` : `
        <section aria-labelledby="rooms-h">
          <h2 id="rooms-h">${t('chooseRoom')}</h2>
          <div class="stay-box"><h3 class="small-heading">${t('yourStay')}</h3>${searchForm({ compact: true })}</div>
          <div class="room-list">${rooms}</div>
        </section>`}
        ${taSection(h)}
        <section>
          <h2>${t('reviews')}</h2>
          ${reviews.length ? `<ul class="review-list">${reviews.map((r) => `
            <li class="review"><div class="card-meta">${stars(r.rating)}<span class="muted small">${fmtDate(r.created_at.slice(0, 10))}</span></div>
              ${r.title ? `<strong>${esc(r.title)}</strong>` : ''}${r.body ? `<p class="readable" dir="auto">${esc(r.body)}</p>` : ''}</li>`).join('')}</ul>`
            : `<p class="muted">${t('noReviews')}</p>`}
        </section>
      </div>
    </div>`;
}

function viewSignIn(params) {
  const mode = params.get('mode') === 'up' ? 'up' : 'in';
  const next = params.get('next') || '#/account';
  const reason = params.get('reason');
  const msg = state.authMessage;
  return `
    <section class="auth">
      <h1>${mode === 'up' ? t('signUpTitle') : t('signInTitle')}</h1>
      ${reason ? `<p class="notice">${icon('info')}${t(reason === 'save' ? 'signInToSave' : 'signInToBook')}</p>` : ''}
      <div class="tabs" role="tablist">
        <a role="tab" aria-selected="${mode === 'in'}" class="tab ${mode === 'in' ? 'is-on' : ''}" href="#/signin?mode=in&next=${encodeURIComponent(next)}${reason ? `&reason=${reason}` : ''}">${t('signInTab')}</a>
        <a role="tab" aria-selected="${mode === 'up'}" class="tab ${mode === 'up' ? 'is-on' : ''}" href="#/signin?mode=up&next=${encodeURIComponent(next)}${reason ? `&reason=${reason}` : ''}">${t('signUpTab')}</a>
      </div>
      <form class="stack" data-form="auth" data-mode="${mode}" data-next="${esc(next)}" novalidate>
        ${mode === 'up' ? `<div class="field"><label for="a-name">${t('fullName')}</label><input id="a-name" name="full_name" required autocomplete="name"></div>` : ''}
        <div class="field"><label for="a-email">${t('email')}</label><input id="a-email" name="email" type="email" required autocomplete="email"></div>
        <div class="field"><label for="a-pass">${t('password')}</label>
          <input id="a-pass" name="password" type="password" required minlength="6" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" aria-describedby="a-pass-help">
          <p class="help" id="a-pass-help">${t('passwordHelp')}</p></div>
        ${msg ? `<p class="${msg.type === 'error' ? 'form-error' : 'notice'}" role="${msg.type === 'error' ? 'alert' : 'status'}">${icon(msg.type === 'error' ? 'circle-alert' : 'info')}${esc(msg.text)}</p>` : ''}
        <button class="btn btn-primary btn-block" type="submit">${mode === 'up' ? t('signUpAction') : t('signInAction')}</button>
      </form>
    </section>`;
}

function bookingItem(b) {
  const upcoming = b.check_in > todayISO() && ['pending', 'confirmed'].includes(b.status);
  const canReview = ['confirmed', 'completed'].includes(b.status) && b.check_out <= todayISO() && !(b.reviews || []).length;
  const confirming = state.cancelConfirmId === b.id;
  return `
    <li class="card booking-item">
      <div class="booking-main">
        <div class="booking-title">
          <h3><a href="#/hotel/${encodeURIComponent(b.hotels?.slug || '')}">${esc(b.hotels?.name || '')}</a></h3>
          <span class="status status-${b.status}">${t('status')[b.status] || b.status}</span>
        </div>
        <p class="muted">${esc(b.room_types?.name || '')} · ${esc(b.rate_plans?.name || '')}</p>
        <ul class="facts">
          <li>${icon('calendar')}${fmtDate(b.check_in)} – ${fmtDate(b.check_out)} · ${t('nights', nightsBetween(b.check_in, b.check_out))}</li>
          <li>${icon('users')}${t('guests', b.adults, b.children)} · ${t('roomsCount', b.rooms)}</li>
        </ul>
        ${b.special_requests ? `<p class="muted small">${esc(b.special_requests)}</p>` : ''}
      </div>
      <div class="booking-side">
        <strong class="price-lg">${money(b.total_price, b.currency)}</strong>${approx(b.total_price, b.currency)}
        ${upcoming && !confirming ? `<button class="btn btn-ghost btn-danger" type="button" data-action="cancel-booking" data-id="${b.id}">${t('cancelBooking')}</button>` : ''}
        ${confirming ? `<div class="confirm-row" role="group">
            <button class="btn btn-danger-solid" type="button" data-action="confirm-cancel" data-id="${b.id}">${t('confirmCancel')}</button>
            <button class="btn btn-ghost" type="button" data-action="keep-booking">${t('keepBooking')}</button></div>` : ''}
        ${(b.reviews || []).length ? `<span class="muted small with-icon">${icon('circle-check')}${t('reviewed')}</span>` : ''}
        ${canReview && state.reviewOpenId !== b.id ? `<button class="btn btn-secondary" type="button" data-action="open-review" data-id="${b.id}">${t('writeReview')}</button>` : ''}
      </div>
      ${canReview && state.reviewOpenId === b.id ? `
        <form class="review-form stack" data-form="review" data-booking="${b.id}" data-hotel="${b.hotel_id}" novalidate>
          <fieldset class="rating-field"><legend>${t('rating')}</legend>
            ${[5, 4, 3, 2, 1].map((n) => `<label class="rating-opt"><input type="radio" name="rating" value="${n}" ${n === 5 ? 'checked' : ''}><span>${n} ${icon('star', 'icon-star')}</span></label>`).join('')}
          </fieldset>
          <div class="field"><label for="r-title-${b.id}">${t('reviewTitle')}</label><input id="r-title-${b.id}" name="title" maxlength="120"></div>
          <div class="field"><label for="r-body-${b.id}">${t('reviewBody')}</label><textarea id="r-body-${b.id}" name="body" rows="3" maxlength="2000"></textarea></div>
          <div class="form-actions"><button class="btn btn-primary" type="submit">${t('submitReview')}</button>
            <button class="btn btn-ghost" type="button" data-action="close-review">${t('cancel')}</button></div>
        </form>` : ''}
    </li>`;
}

function viewAccount() {
  if (!state.authReady) return `<div class="card skeleton sk-room"></div>`;
  if (!state.user) {
    go(`#/signin?next=${encodeURIComponent('#/account')}`);
    return '';
  }
  const p = state.profile || {};
  const favIds = [...state.favorites];
  ensureHotels(favIds).then((loaded) => loaded && render());
  const favHotels = favIds.map((id) => state.hotelCache.get(id)).filter(Boolean);
  let bookings;
  if (state.bookingsStatus === 'loading' || state.bookingsStatus === 'idle') bookings = `<div class="card skeleton sk-room"></div>`;
  else if (state.bookingsStatus === 'error') bookings = emptyState('circle-alert', t('loadErrorTitle'), t('loadErrorText'), `<button class="btn btn-secondary" type="button" data-action="reload-bookings">${t('retry')}</button>`);
  else bookings = state.bookings.length
    ? `<ul class="booking-list">${state.bookings.map(bookingItem).join('')}</ul>`
    : emptyState('calendar', t('noBookings'), '', `<a class="btn btn-secondary" href="#/">${t('findHotel')}</a>`);
  return `
    <div class="account-head">
      <h1>${t('accountTitle')}</h1>
      <button class="btn btn-ghost" type="button" data-action="sign-out">${icon('log-out', 'flip-rtl')}<span>${t('signOut')}</span></button>
    </div>
    <div class="account-layout">
      <section aria-labelledby="bk-h" class="account-main">
        <h2 id="bk-h">${t('myBookings')}</h2>
        ${bookings}
        <h2>${t('favorites')}</h2>
        ${favHotels.length ? `<ul class="fav-list">${favHotels.map((h) => `
          <li class="card fav-item">
            ${hotelImages(h)[0] ? `<img src="${esc(hotelImages(h)[0].url)}" alt="" width="96" height="64" loading="lazy">` : ''}
            <div><a href="#/hotel/${encodeURIComponent(h.slug)}"><strong>${esc(h.name)}</strong></a><p class="muted small">${esc(placeCity(h))}</p></div>
            <button class="icon-btn is-on" type="button" data-action="toggle-fav" data-id="${h.id}" aria-label="${t('removeFavorite')}">${icon('heart')}</button>
          </li>`).join('')}</ul>` : `<p class="muted">${t('noFavorites')}</p>`}
      </section>
      <section aria-labelledby="pr-h" class="card account-side">
        <h2 id="pr-h">${t('profile')}</h2>
        <form class="stack" data-form="profile" novalidate>
          <div class="field"><label for="p-email">${t('email')}</label><input id="p-email" value="${esc(state.user.email || '')}" disabled></div>
          <div class="field"><label for="p-name">${t('fullName')}</label><input id="p-name" name="full_name" autocomplete="name" value="${esc(p.full_name || '')}" maxlength="120"></div>
          <div class="field"><label for="p-phone">${t('phone')}</label><input id="p-phone" name="phone" type="tel" autocomplete="tel" value="${esc(p.phone || '')}" maxlength="30" dir="ltr"></div>
          ${state.profileError ? `<p class="form-error" role="alert">${icon('circle-alert')}${esc(state.profileError)}</p>` : ''}
          <button class="btn btn-primary" type="submit">${t('saveProfile')}</button>
        </form>
      </section>
    </div>`;
}

function viewCompare() {
  const hotels = state.compare.map((id) => state.hotelCache.get(id)).filter(Boolean);
  if (hotels.length < state.compare.length) {
    ensureHotels(state.compare).then((loaded) => loaded && render());
    if (state.compare.some((id) => pendingIds.has(id))) return skeletonCards(1);
  }
  if (hotels.length < 1) {
    return `<a class="back-link" href="#/">${icon('arrow-left', 'flip-rtl')}${t('back')}</a>` +
      emptyState('scale', t('compareTitle'), t('compareEmpty'), `<a class="btn btn-secondary" href="#/">${t('findHotel')}</a>`);
  }
  const data = hotels.map((h) => {
    const offers = offersFor(h.id);
    return { h, offers, best: cheapest(offers), codes: allAmenityCodes(h), rating: ratingOf(h) };
  });
  const amenityNames = new Map();
  hotels.forEach((h) => [...hotelAmenities(h), ...(h.room_types || []).flatMap(roomAmenities)].forEach((a) => amenityNames.set(a.code, a.name)));
  const yesNo = (v) => (v ? `<span class="yes">${icon('check')}<span class="sr-only">${t('yes')}</span></span>` : `<span class="muted">—<span class="sr-only">${t('no')}</span></span>`);
  const row = (label, cells) => `<tr><th scope="row">${label}</th>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`;
  return `
    <a class="back-link" href="#/">${icon('arrow-left', 'flip-rtl')}${t('back')}</a>
    <div class="account-head">
      <h1>${t('compareTitle')}</h1>
      <button class="btn btn-ghost" type="button" data-action="clear-compare">${t('clearCompare')}</button>
    </div>
    <p class="muted">${fmtDate(state.search.checkIn)} – ${fmtDate(state.search.checkOut)} · ${t('guests', state.search.adults, state.search.children)}</p>
    <div class="table-wrap">
      <table class="compare-table">
        <thead><tr><td></td>${data.map(({ h }) => `
          <th scope="col">
            ${hotelImages(h)[0] ? `<img src="${esc(hotelImages(h)[0].url)}" alt="" width="240" height="160" loading="lazy">` : ''}
            <a href="#/hotel/${encodeURIComponent(h.slug)}">${esc(h.name)}</a>
            <button class="btn btn-ghost btn-sm" type="button" data-action="toggle-compare" data-id="${h.id}">${icon('x')}<span>${t('remove')}</span></button>
          </th>`).join('')}</tr></thead>
        <tbody>
          ${row(t('lowestPrice'), data.map(({ h, best }) => (best ? `<strong>${money(best.nightly_price, best.currency)}</strong>${approx(best.nightly_price, best.currency)}` : `<span class="muted">${isInfoOnly(h) ? t('infoOnly') : t('soldOut')}</span>`)))}
          ${row(t('stayTotal'), data.map(({ best }) => (best ? money(best.total_price, best.currency) : '—')))}
          ${row(t('stars'), data.map(({ h }) => stars(h.star_rating) || '—'))}
          ${row(t('guestRating'), data.map(({ rating }) => (rating ? `${rating.avg.toFixed(1)} · ${t('reviewCount', rating.count)}` : '—')))}
          ${row(t('location'), data.map(({ h }) => esc(placeLine(h))))}
          ${row(t('hasFreeCancel'), data.map(({ offers }) => yesNo(offers.some((o) => o.is_refundable))))}
          ${row(t('hasBreakfast'), data.map(({ offers, codes }) => yesNo(offers.some((o) => o.breakfast_included) || codes.has('breakfast'))))}
          ${[...amenityNames].map(([code, name]) => row(`<span class="with-icon">${icon(AMENITY_ICONS[code] || 'check')}${esc(name)}</span>`, data.map(({ codes }) => yesNo(codes.has(code))))).join('')}
          ${row('', data.map(({ h }) => `<a class="btn btn-secondary" href="#/hotel/${encodeURIComponent(h.slug)}">${t('viewRooms')}</a>`))}
        </tbody>
      </table>
    </div>`;
}

function renderChrome() {
  const sel = document.getElementById('currencySelect');
  sel.setAttribute('aria-label', t('currencyLabel'));
  sel.title = t('currencyLabel');
  sel.innerHTML = [['', t('currencyOriginal')], ...DISPLAY_CURRENCIES.map((c) => [c, c])]
    .map(([v, label]) => `<option value="${v}" ${v === getDisplayCurrency() ? 'selected' : ''}>${label}</option>`).join('');
  document.getElementById('footerCredits').innerHTML = `
    <h2 class="small-heading">${t('creditsTitle')}</h2>
    <ul class="credits">
      <li><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">${t('creditMaps')}</a></li>
      <li><a href="https://open-meteo.com/" target="_blank" rel="noopener">${t('creditWeather')}</a></li>
      <li><a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">${t('creditFx')}</a></li>
    </ul>`;
  document.getElementById('langToggle').innerHTML = `${icon('languages')}<span>${t('switchLang')}</span>`;
  document.getElementById('langToggle').setAttribute('lang', getLang() === 'ar' ? 'en' : 'ar');
  const account = document.getElementById('accountLink');
  account.innerHTML = `${icon('user')}<span>${state.user ? t('account') : t('signIn')}</span>`;
  account.href = state.user ? '#/account' : '#/signin';
  document.querySelector('.brand').setAttribute('aria-label', t('home'));
  document.querySelector('.skip-link').textContent = t('skip');

  const bar = document.getElementById('compareBar');
  const route = currentRoute().name;
  if (state.compare.length && route !== 'compare') {
    bar.hidden = false;
    bar.innerHTML = `<div class="container compare-inner">
      <span>${icon('scale')} ${t('compareCount', state.compare.length)}</span>
      <div class="card-actions">
        <button class="btn btn-ghost" type="button" data-action="clear-compare">${t('clearCompare')}</button>
        <a class="btn btn-primary" href="#/compare">${t('compareNow')}</a>
      </div></div>`;
  } else {
    bar.hidden = true;
    bar.innerHTML = '';
  }
}

let lastRouteKey = '';
let skipDraftRestore = false; // set when an action deliberately resets form fields
const editedFields = new Set(); // ids of fields the person changed and hasn't saved yet
function render() {
  const route = currentRoute();
  let html = '';
  if (route.name === 'hotel') html = viewHotel(route.slug);
  else if (route.name === 'account') html = viewAccount();
  else if (route.name === 'signin') html = viewSignIn(route.params);
  else if (route.name === 'compare') html = viewCompare();
  else html = viewHome();

  // Keep focus and caret inside the field the person is typing in across re-renders.
  const active = document.activeElement;
  const activeId = active && app.contains(active) ? active.id : null;
  const caret = activeId && 'selectionStart' in active ? active.selectionStart : null;

  // On a re-render of the same page, keep whatever the person has typed but not yet saved.
  const sameRoute = location.hash === lastRouteKey;
  const drafts = new Map();
  if (sameRoute && !skipDraftRestore) {
    editedFields.forEach((id) => {
      const el = document.getElementById(id);
      if (el && app.contains(el) && el.type !== 'password' && !el.disabled) drafts.set(id, el.value);
    });
  }
  if (!sameRoute || skipDraftRestore) editedFields.clear();
  skipDraftRestore = false;

  app.innerHTML = html;
  drafts.forEach((value, id) => {
    const el = document.getElementById(id);
    if (el && !el.disabled) el.value = value;
  });
  renderChrome();
  mountHotelMap();
  if (route.name === 'home') loadCityPhotos();
  if (route.name === 'hotel') {
    const h = hotelBySlug(route.slug);
    if (h) { ensureTripadvisor(h); ensureWeather(h); }
  }
  createIcons({ icons: ICONS, attrs: { 'stroke-width': 1.75 } });
  document.title = `Yalla Now${route.name === 'hotel' ? ` · ${hotelBySlug(route.slug)?.name || ''}` : ''}`;

  const routeKey = location.hash;
  if (routeKey !== lastRouteKey) {
    lastRouteKey = routeKey;
    window.scrollTo(0, 0);
  } else if (activeId) {
    const el = document.getElementById(activeId);
    if (el) {
      el.focus();
      if (caret !== null && 'setSelectionRange' in el) try { el.setSelectionRange(caret, caret); } catch { /* not a text input */ }
    }
  }
}

// The page is re-rendered with innerHTML, so the old map is removed and a new one is drawn each time.
let hotelMap = null;
async function mountHotelMap() {
  if (hotelMap) { hotelMap.remove(); hotelMap = null; }
  const el = document.getElementById('hotel-map');
  if (!el) return;
  const { mountMap } = await import('./map.js');
  if (!el.isConnected) return; // the page changed while Leaflet was loading
  if (hotelMap) hotelMap.remove();
  hotelMap = mountMap(el, { lat: Number(el.dataset.lat), lng: Number(el.dataset.lng), label: el.dataset.label, approx: Boolean(el.dataset.approx) });
}

// ─── Actions ──────────────────────────────────────────────────────────────────
function saveCompare() {
  sessionStorage.setItem('yalla.compare', JSON.stringify(state.compare));
}

async function toggleFavorite(hotelId) {
  if (!state.user) {
    go(`#/signin?reason=save&next=${encodeURIComponent(location.hash || '#/')}`);
    return;
  }
  const on = state.favorites.has(hotelId);
  // Optimistic update, rolled back if the database refuses.
  on ? state.favorites.delete(hotelId) : state.favorites.add(hotelId);
  render();
  const res = on
    ? await db.from('favorites').delete().eq('user_id', state.user.id).eq('hotel_id', hotelId)
    : await db.from('favorites').insert({ user_id: state.user.id, hotel_id: hotelId });
  if (res.error && !(res.error.code === '23505')) {
    on ? state.favorites.add(hotelId) : state.favorites.delete(hotelId);
    render();
    toast(errorText(res.error));
  }
}

function toggleCompare(hotelId) {
  if (state.compare.includes(hotelId)) state.compare = state.compare.filter((id) => id !== hotelId);
  else if (state.compare.length >= MAX_COMPARE) {
    toast(t('compareFull'));
    return;
  } else state.compare = [...state.compare, hotelId];
  saveCompare();
  render();
}

app.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'SELECT') return;
  const { action, id } = el.dataset;
  switch (action) {
    case 'toggle-fav': return toggleFavorite(id);
    case 'toggle-compare': return toggleCompare(id);
    case 'filter': state.filter = el.dataset.filter; render(); return runSearch();
    case 'more-results': return runSearch({ append: true });
    case 'retry': loadCatalog(); return loadAvailability();
    case 'clear-filters':
      skipDraftRestore = true;
      state.filter = 'all';
      state.search.q = '';
      localStorage.setItem('yalla.search', JSON.stringify(state.search));
      render();
      return runSearch();
    case 'pick-city':
      skipDraftRestore = true;
      state.search.q = state.search.q === el.dataset.city ? '' : el.dataset.city;
      localStorage.setItem('yalla.search', JSON.stringify(state.search));
      render();
      runSearch();
      document.getElementById('results')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      return;
    case 'clear-compare': state.compare = []; saveCompare(); return render();
    case 'book':
      if (!state.user) {
        go(`#/signin?reason=book&next=${encodeURIComponent(location.hash)}`);
        return;
      }
      state.bookingPlanId = el.dataset.plan;
      state.bookingError = null;
      render();
      document.getElementById('b-name')?.focus();
      return;
    case 'close-booking': state.bookingPlanId = null; state.bookingError = null; return render();
    case 'cancel-booking': state.cancelConfirmId = id; return render();
    case 'keep-booking': state.cancelConfirmId = null; return render();
    case 'confirm-cancel': {
      el.disabled = true;
      const { error } = await db.rpc('cancel_booking', { p_booking_id: id });
      state.cancelConfirmId = null;
      if (error) toast(errorText(error));
      else toast(t('bookingCancelled'));
      await loadBookings();
      loadAvailability();
      return;
    }
    case 'open-review': state.reviewOpenId = id; return render();
    case 'close-review': state.reviewOpenId = null; return render();
    case 'reload-bookings': return loadBookings();
    case 'sign-out':
      await db.auth.signOut();
      toast(t('signedOut'));
      go('#/');
      return;
    default:
  }
});
document.getElementById('compareBar').addEventListener('click', (e) => {
  if (e.target.closest('[data-action="clear-compare"]')) {
    state.compare = [];
    saveCompare();
    render();
  }
});
document.getElementById('currencySelect').addEventListener('change', async (e) => {
  setDisplayCurrency(e.target.value);
  if (e.target.value) await loadRates();
  render();
});
if (getDisplayCurrency()) loadRates().then((ok) => ok && render());

document.getElementById('langToggle').addEventListener('click', () => {
  setLang(getLang() === 'ar' ? 'en' : 'ar');
  render();
});

app.addEventListener('change', (e) => {
  if (e.target.matches('[data-action="sort"]')) {
    state.sort = e.target.value;
    render();
    runSearch();
  }
  // Keep the check-out minimum one day after check-in while the person picks dates.
  if (e.target.name === 'checkIn') {
    const out = e.target.form.elements.checkOut;
    out.min = addDays(e.target.value || todayISO(), 1);
    if (out.value <= e.target.value) out.value = addDays(e.target.value, Math.max(1, nightsBetween(state.search.checkIn, state.search.checkOut)));
  }
});
app.addEventListener('input', (e) => {
  if (e.target.id && e.target.dataset.action !== 'sort') editedFields.add(e.target.id);
  // Destination filters as you type; dates and guests wait for the search button.
  if (e.target.name === 'q' && e.target.form?.dataset.form === 'search') {
    state.search.q = e.target.value;
    localStorage.setItem('yalla.search', JSON.stringify(state.search));
    searchSoon();
  }
});

app.addEventListener('submit', async (e) => {
  const form = e.target;
  e.preventDefault();
  const kind = form.dataset.form;
  const submit = form.querySelector('[type="submit"]');
  const busy = (on, label) => {
    if (!submit) return;
    submit.disabled = on;
    submit.setAttribute('aria-busy', String(on));
    if (label) submit.dataset.label = submit.innerHTML;
    if (on && label) submit.innerHTML = `<span>${label}</span>`;
    if (!on && submit.dataset.label) submit.innerHTML = submit.dataset.label;
  };
  const f = new FormData(form);

  if (kind === 'search') {
    state.search = {
      q: f.has('q') ? String(f.get('q') || '') : state.search.q,
      checkIn: String(f.get('checkIn') || ''),
      checkOut: String(f.get('checkOut') || ''),
      adults: Number(f.get('adults')),
      children: Number(f.get('children')),
      rooms: Number(f.get('rooms')),
    };
    state.bookingPlanId = null;
    localStorage.setItem('yalla.search', JSON.stringify(state.search));
    form.querySelectorAll('[id]').forEach((el) => { if (el.id !== 'f-q') editedFields.delete(el.id); });
    await loadAvailability();
    return;
  }

  if (kind === 'booking') {
    const name = String(f.get('guest_name') || '').trim();
    const email = String(f.get('guest_email') || '').trim();
    if (!name || !email || !form.elements.guest_email.checkValidity()) {
      state.bookingError = errorText('guest name and email are required');
      render();
      return;
    }
    busy(true, t('booking'));
    const s = state.search;
    const { error } = await db.rpc('create_booking', {
      p_rate_plan_id: form.dataset.plan,
      p_check_in: s.checkIn,
      p_check_out: s.checkOut,
      p_adults: s.adults,
      p_children: s.children,
      p_rooms: s.rooms,
      p_guest_name: name,
      p_guest_email: email,
      p_special_requests: String(f.get('special_requests') || '').trim() || null,
    });
    if (error) {
      busy(false);
      state.bookingError = errorText(error);
      render();
      loadAvailability();
      return;
    }
    state.bookingPlanId = null;
    state.bookingError = null;
    toast(t('bookingSaved'));
    loadAvailability();
    go('#/account');
    return;
  }

  if (kind === 'auth') {
    const mode = form.dataset.mode;
    const email = String(f.get('email') || '').trim();
    const password = String(f.get('password') || '');
    const fullName = String(f.get('full_name') || '').trim();
    if (!email || !form.elements.email.checkValidity() || password.length < 6 || (mode === 'up' && !fullName)) {
      state.authMessage = { type: 'error', text: mode === 'up' && !fullName ? `${t('fullName')}?` : `${t('email')} / ${t('passwordHelp')}` };
      render();
      return;
    }
    busy(true, t('working'));
    const res = mode === 'up'
      ? await db.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
      : await db.auth.signInWithPassword({ email, password });
    if (res.error) {
      busy(false);
      state.authMessage = { type: 'error', text: errorText(res.error) };
      render();
      return;
    }
    if (mode === 'up' && !res.data.session) {
      state.authMessage = { type: 'info', text: t('confirmEmail') };
      go(`#/signin?mode=in&next=${encodeURIComponent(form.dataset.next)}`);
      return;
    }
    state.authMessage = null;
    toast(mode === 'up' ? t('accountCreated') : t('welcomeBack'));
    go(form.dataset.next || '#/account');
    return;
  }

  if (kind === 'profile') {
    busy(true, t('working'));
    const values = { full_name: String(f.get('full_name') || '').trim() || null, phone: String(f.get('phone') || '').trim() || null };
    const { data, error } = await db.from('profiles').update(values).eq('id', state.user.id).select('id, full_name, phone').maybeSingle();
    busy(false);
    if (error || !data) {
      state.profileError = errorText(error);
      render();
      return;
    }
    state.profileError = null;
    state.profile = data;
    form.querySelectorAll('[id]').forEach((el) => editedFields.delete(el.id));
    toast(t('profileSaved'));
    render();
    return;
  }

  if (kind === 'review') {
    busy(true, t('working'));
    const { error } = await db.from('reviews').insert({
      hotel_id: form.dataset.hotel,
      booking_id: form.dataset.booking,
      user_id: state.user.id,
      rating: Number(f.get('rating')),
      title: String(f.get('title') || '').trim() || null,
      body: String(f.get('body') || '').trim() || null,
    });
    busy(false);
    if (error) {
      toast(errorText(error));
      return;
    }
    state.reviewOpenId = null;
    toast(t('reviewSaved'));
    state.hotelCache.delete(form.dataset.hotel);
    await loadBookings();
    runSearch();
  }
});

window.addEventListener('hashchange', () => {
  const route = currentRoute();
  state.bookingPlanId = null;
  state.cancelConfirmId = null;
  if (route.name !== 'signin') state.authMessage = null;
  if (route.name === 'account') loadBookings();
  render();
});

// ─── Start ────────────────────────────────────────────────────────────────────
db.auth.onAuthStateChange((_event, session) => {
  state.session = session;
  state.authReady = true;
  // Supabase recommends not awaiting other calls inside this callback.
  setTimeout(loadUserData, 0);
});

render();
loadCatalog();
loadAvailability();
