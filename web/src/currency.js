// Currency conversion with ExchangeRate-API's open endpoint (free, no key, rates updated once a day).
// Its terms ask us to cache the rates until the next update and to credit them, so the rates are kept in
// localStorage until `time_next_update_unix`, and the site footer links to exchangerate-api.com.
// Converted prices are only a guide: bookings are always charged in the hotel's own currency.

const URL_USD = 'https://open.er-api.com/v6/latest/USD';
const CACHE_KEY = 'yalla.fx';
export const DISPLAY_CURRENCIES = ['USD', 'EUR', 'GBP', 'EGP', 'AED', 'SAR', 'JOD', 'MAD', 'TRY', 'KWD'];

let rates = null; // { USD: 1, EGP: 53.9, ... } per 1 USD
let display = localStorage.getItem('yalla.currency') || '';

export const getDisplayCurrency = () => display;
export function setDisplayCurrency(code) {
  display = DISPLAY_CURRENCIES.includes(code) ? code : '';
  localStorage.setItem('yalla.currency', display);
}

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (c && c.rates && Date.now() / 1000 < c.next) return c.rates;
  } catch { /* ignore a broken cache */ }
  return null;
}

// Loads the rates once (from cache when still fresh). Resolves to true when conversion is possible.
let loading = null;
export function loadRates() {
  if (rates) return Promise.resolve(true);
  const cached = readCache();
  if (cached) { rates = cached; return Promise.resolve(true); }
  loading ??= fetch(URL_USD)
    .then((r) => r.json())
    .then((d) => {
      if (d.result !== 'success' || !d.rates) throw new Error(d['error-type'] || 'bad response');
      rates = d.rates;
      localStorage.setItem(CACHE_KEY, JSON.stringify({ rates, next: d.time_next_update_unix || Date.now() / 1000 + 43200 }));
      return true;
    })
    .catch((e) => { console.info('Exchange rates unavailable:', e.message); loading = null; return false; });
  return loading;
}

// Converts an amount between currencies through USD. Returns null when either rate is missing.
export function convert(amount, from, to) {
  if (!rates || !rates[from] || !rates[to]) return null;
  return (Number(amount) / rates[from]) * rates[to];
}
