-- Real hotels imported from OpenStreetMap (© OpenStreetMap contributors, ODbL) for information only.
-- Name, star rating, coordinates and address come from OSM tags; no room types, so no prices and no booking.
-- osm is the OSM element (type/id): see https://www.openstreetmap.org/<osm>. Idempotent: re-running updates by slug.

with data(slug, name, city, country, address, star_rating, currency, osm, lat, lng) as (
  values
  ('isis-island-aswan', 'Isis Island', 'Aswan', 'Egypt', 'Mahata Al Meyah Road, Taqouk Mountain', 4, 'EGP', 'way/103964582', 24.0786480, 32.8796167),
  ('hatta-fort-hotel-dubai', 'Hatta Fort Hotel', 'Dubai', 'United Arab Emirates', 'E44, Sufayri, Hatta', 4, 'AED', 'way/387003353', 24.8203931, 56.1353129),
  ('hyatt-centric-levent-istanbul', 'Hyatt Centric Levent İstanbul', 'Istanbul', 'Türkiye', 'Karakol Sokağı, Levent Mahallesi, Beşiktaş', 5, 'TRY', 'way/1389592967', 41.0754417, 29.0154069),
  ('wyndham-grand-istanbul-levent-istanbul', 'Wyndham Grand Istanbul Levent', 'Istanbul', 'Türkiye', 'Büyükdere Caddesi, Levent Mahallesi, Şişli', 5, 'TRY', 'node/3560449761', 41.0772788, 29.0125930),
  ('point-hotel-barbaros-istanbul', 'Point Hotel Barbaros', 'Istanbul', 'Türkiye', 'Yıldız Posta Caddesi, Esentepe Mahallesi, Şişli', 5, 'TRY', 'node/1365850199', 41.0641361, 29.0106091),
  ('dedeman-istanbul', 'Dedeman İstanbul', 'Istanbul', 'Türkiye', 'Yıldız Posta Caddesi, Gayrettepe Mahallesi, Beşiktaş', 5, 'TRY', 'way/597247202', 41.0640428, 29.0099086),
  ('doubletree-by-hilton-istanbul-gayrettepe-istanbul', 'DoubleTree by Hilton Istanbul Gayrettepe', 'Istanbul', 'Türkiye', 'Büyükdere Caddesi, Esentepe Mahallesi, Şişli', 5, 'TRY', 'node/3374869261', 41.0675929, 29.0042370),
  ('hilton-istanbul-maslak-istanbul', 'Hilton Istanbul Maslak', 'Istanbul', 'Türkiye', 'Büyükdere Caddesi, Maslak Mahallesi, Sarıyer', 5, 'TRY', 'way/423624178', 41.1093083, 29.0230454),
  ('conrad-istanbul-bosphorus-istanbul', 'Conrad Istanbul Bosphorus', 'Istanbul', 'Türkiye', 'Saray Caddesi, Cihannüma Mahallesi, Beşiktaş', 5, 'TRY', 'way/324067247', 41.0471343, 29.0094576),
  ('royal-mirage-deluxe-hotel-marrakech', 'Royal Mirage Deluxe Hôtel', 'Marrakech', 'Morocco', 'Rue du Temple, Gueliz, Marrakech', 5, 'MAD', 'node/3213651404', 31.6261792, -8.0025597),
  ('hivernage-hotel-spa-marrakech', 'Hivernage Hotel & SPA', 'Marrakech', 'Morocco', 'Rue du Temple, Gueliz, Marrakech', 5, 'MAD', 'way/577202734', 31.6223578, -8.0012422),
  ('hotel-ryads-barriere-le-naoura-marrakech', 'Hôtel & Ryads Barrière Le Naoura', 'Marrakech', 'Morocco', 'Rue El Adala, Medina, Marrakech', 5, 'MAD', 'way/373747008', 31.6286722, -7.9970769)
)
insert into public.hotels (slug, name, city, country, address, star_rating, currency, description, latitude, longitude, is_published)
select slug, name, city, country, nullif(address, ''), star_rating, currency,
       'Listed from OpenStreetMap (' || osm || '). Check details on the hotel''s official site.', lat, lng, true
from data
on conflict (slug) do update set
  name = excluded.name, city = excluded.city, country = excluded.country, address = excluded.address,
  star_rating = excluded.star_rating, currency = excluded.currency, description = excluded.description,
  latitude = excluded.latitude, longitude = excluded.longitude;
