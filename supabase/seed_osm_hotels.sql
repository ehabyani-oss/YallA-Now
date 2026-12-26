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
  ('hotel-ryads-barriere-le-naoura-marrakech', 'Hôtel & Ryads Barrière Le Naoura', 'Marrakech', 'Morocco', 'Rue El Adala, Medina, Marrakech', 5, 'MAD', 'way/373747008', 31.6286722, -7.9970769),
  ('sofitel-cairo', 'Sofitel Cairo', 'Cairo', 'Egypt', 'Kornish Al Nil Street, Al-Sabtiyya, Cairo', 5, 'EGP', 'way/97937694', 30.0654238, 31.2281920),
  ('belle-vue-hotel-amman', 'Belle Vue Hotel', 'Amman', 'Jordan', 'Al-Kulliyah Al-Ilmyah Al-Islamiyah Street, Amman', 4, 'JOD', 'way/179095757', 31.9510208, 35.9160701),
  ('regency-palace-hotel-amman', 'Regency Palace Hotel', 'Amman', 'Jordan', 'Tarsheeha Street, Amman', 4, 'JOD', 'node/474976842', 31.9757627, 35.9066233),
  ('geneva-hotel-amman', 'Geneva Hotel', 'Amman', 'Jordan', 'Abdullah Ghosheh Street, Al-Rawabi, Amman', 4, 'JOD', 'node/535400294', 31.9634010, 35.8568498),
  ('sheraton-al-nabil-amman', 'Sheraton Al Nabil', 'Amman', 'Jordan', 'Muhammad Ali Jinnah Street, Amman', 5, 'JOD', 'way/200129432', 31.9603313, 35.8801397),
  ('grand-hyatt-amman', 'Grand Hyatt Amman', 'Amman', 'Jordan', 'Al-Sharif Al-Hussein Bin Ali Street, Amman', 5, 'JOD', 'way/200945992', 31.9558457, 35.9095394),
  ('signia-by-hilton-amman', 'Signia by Hilton Amman', 'Amman', 'Jordan', 'Al-Qadhi Ayyadh Street, Amman', 5, 'JOD', 'node/10235618509', 31.9684555, 35.8973019),
  ('sea-star-beau-rivage-hotel-hurghada', 'Sea Star Beau Rivage Hotel', 'Hurghada', 'Egypt', 'Hassn Mohamed Ismail Street, Al Dahar, Hurghada', 4, 'EGP', 'way/99870856', 27.2662138, 33.8054246),
  ('steigenberger-al-dau-beach-hurghada', 'Steigenberger Al Dau Beach', 'Hurghada', 'Egypt', 'Youssef Afifi Street, New Town, Hurghada', 5, 'EGP', 'way/99756110', 27.1638459, 33.8257462),
  ('sunrise-crystal-bay-resort-hurghada', 'Sunrise Crystal Bay Resort', 'Hurghada', 'Egypt', 'Sahl Hashish Road, Hurghada', 5, 'EGP', 'way/99750702', 27.1015605, 33.8279638),
  ('ali-baba-palace-hurghada', 'Ali Baba Palace', 'Hurghada', 'Egypt', 'Al Nasr Street, Hurghada', 4, 'EGP', 'way/99750726', 27.1047047, 33.8292306),
  ('siva-grand-beach-hurghada', 'Siva Grand Beach', 'Hurghada', 'Egypt', 'Youssef Afifi Street, Touristic Villages, Hurghada', 4, 'EGP', 'way/99771315', 27.1854078, 33.8309970),
  ('moreno-horizon-spa-resort-hurghada', 'Moreno Horizon Spa & Resort', 'Hurghada', 'Egypt', 'Al Bahr Street, Arabia, Hurghada', 4, 'EGP', 'way/99872508', 27.2364456, 33.8475154),
  ('titanic-royal-hurghada', 'Titanic Royal', 'Hurghada', 'Egypt', 'Al Nasr Street, Sakkala, Hurghada', 5, 'EGP', 'way/171496463', 27.1101133, 33.8269117),
  ('sphinx-resort-hurghada', 'Sphinx Resort', 'Hurghada', 'Egypt', 'Al Bahr Street, Arabia, Hurghada', 4, 'EGP', 'way/171487256', 27.2544516, 33.8350822),
  ('the-grand-marina-hurghada', 'The Grand Marina', 'Hurghada', 'Egypt', 'Youssef Afifi Street, New Town, Hurghada', 4, 'EGP', 'way/171494887', 27.1762914, 33.8260394),
  ('meraki-resort-hurghada', 'Meraki Resort', 'Hurghada', 'Egypt', 'Al Bahr Street, Al Dahar, Hurghada', 4, 'EGP', 'way/99870832', 27.2614502, 33.8146502)
)
insert into public.hotels (slug, name, city, country, address, star_rating, currency, description, latitude, longitude, is_published)
select slug, name, city, country, nullif(address, ''), star_rating, currency,
       'Listed from OpenStreetMap (' || osm || '). Check details on the hotel''s official site.', lat, lng, true
from data
on conflict (slug) do update set
  name = excluded.name, city = excluded.city, country = excluded.country, address = excluded.address,
  star_rating = excluded.star_rating, currency = excluded.currency, description = excluded.description,
  latitude = excluded.latitude, longitude = excluded.longitude;
