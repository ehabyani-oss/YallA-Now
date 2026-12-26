-- Real, well-known hotels listed for information only (no room types, so no prices and no booking).
-- Details are general public facts; check them against each hotel's official site before relying on them.
-- tripadvisor_location_id is left empty on purpose: fill it from each hotel's Tripadvisor URL (the number after "-d")
-- so live ratings and reviews appear. No photos are stored: hotel photos are copyrighted.
-- Idempotent: re-running updates the same rows by slug.

with data(slug, name, city, country, address, star_rating, currency, description, amenity_codes) as (
  values
  ('marriott-mena-house-cairo', 'Marriott Mena House, Cairo', 'Giza', 'Egypt', '6 Pyramids Road, Giza, Greater Cairo', 5, 'EGP',
   'Historic hotel at the foot of the Giza Pyramids, set in large gardens. It began as a royal hunting lodge in the 19th century.',
   array['wifi','pool','spa','gym','restaurant']),
  ('four-seasons-cairo-nile-plaza', 'Four Seasons Hotel Cairo at Nile Plaza', 'Cairo', 'Egypt', '1089 Corniche El Nil, Garden City', 5, 'EGP',
   'Riverside tower in Garden City with views over the Nile, several restaurants, a spa and an outdoor pool.',
   array['wifi','pool','spa','gym','restaurant']),
  ('sofitel-legend-old-cataract-aswan', 'Sofitel Legend Old Cataract Aswan', 'Aswan', 'Egypt', 'Abtal El Tahrir Street, Aswan', 5, 'EGP',
   'Victorian-era palace hotel on the Nile, opened in 1899, looking out over Elephantine Island and the desert.',
   array['wifi','pool','spa','restaurant']),
  ('atlantis-the-palm-dubai', 'Atlantis The Palm', 'Dubai', 'United Arab Emirates', 'Crescent Road, The Palm Jumeirah', 5, 'AED',
   'Resort at the tip of Palm Jumeirah with a private beach, the Aquaventure waterpark and a large aquarium.',
   array['wifi','pool','beach','spa','gym','restaurant','family']),
  ('burj-al-arab-jumeirah', 'Burj Al Arab Jumeirah', 'Dubai', 'United Arab Emirates', 'Jumeirah Street, Umm Suqeim 3', 5, 'AED',
   'Sail-shaped, all-suite hotel on its own island off Jumeirah Beach.',
   array['wifi','pool','beach','spa','gym','restaurant']),
  ('ciragan-palace-kempinski-istanbul', 'Çırağan Palace Kempinski Istanbul', 'Istanbul', 'Türkiye', 'Çırağan Caddesi 32, Beşiktaş', 5, 'EUR',
   'Former Ottoman palace on the European shore of the Bosphorus, with an outdoor infinity pool by the water.',
   array['wifi','pool','spa','gym','restaurant']),
  ('la-mamounia-marrakech', 'La Mamounia', 'Marrakech', 'Morocco', 'Avenue Bab Jdid', 5, 'MAD',
   'Palace hotel next to the medina walls, opened in 1923 and known for its gardens.',
   array['wifi','pool','spa','gym','restaurant']),
  ('four-seasons-amman', 'Four Seasons Hotel Amman', 'Amman', 'Jordan', 'Al-Kindi Street, 5th Circle', 5, 'JOD',
   'Hilltop hotel near the 5th Circle with views across the city.',
   array['wifi','pool','spa','gym','restaurant'])
),
upserted as (
  insert into public.hotels (slug, name, city, country, address, star_rating, currency, description, is_published)
  select slug, name, city, country, address, star_rating, currency, description, true from data
  on conflict (slug) do update set
    name = excluded.name, city = excluded.city, country = excluded.country, address = excluded.address,
    star_rating = excluded.star_rating, currency = excluded.currency, description = excluded.description
  returning id, slug
)
insert into public.hotel_amenities (hotel_id, amenity_id)
select u.id, a.id
from upserted u
join data d on d.slug = u.slug
join public.amenities a on a.code = any (d.amenity_codes)
on conflict do nothing;

select slug, name, city, (select count(*) from public.hotel_amenities ha where ha.hotel_id = h.id) as amenities
from public.hotels h
where slug in ('marriott-mena-house-cairo','four-seasons-cairo-nile-plaza','sofitel-legend-old-cataract-aswan','atlantis-the-palm-dubai',
               'burj-al-arab-jumeirah','ciragan-palace-kempinski-istanbul','la-mamounia-marrakech','four-seasons-amman')
order by city;

-- Map coordinates from OpenStreetMap (© OpenStreetMap contributors, ODbL), looked up with Nominatim on 2026-12-25.
update public.hotels h set latitude = v.lat, longitude = v.lon
from (values
  ('marriott-mena-house-cairo', 29.9858579, 31.1327491),
  ('four-seasons-cairo-nile-plaza', 30.0362273, 31.2293727),
  ('sofitel-legend-old-cataract-aswan', 24.0823108, 32.8877916),
  ('atlantis-the-palm-dubai', 25.1304806, 55.1171610),
  ('burj-al-arab-jumeirah', 25.1413271, 55.1853967),
  ('ciragan-palace-kempinski-istanbul', 41.0434671, 29.0153145),
  ('la-mamounia-marrakech', 31.6213829, -7.9974419),
  ('four-seasons-amman', 31.9617045, 35.8809871)
) as v(slug, lat, lon)
where h.slug = v.slug;
