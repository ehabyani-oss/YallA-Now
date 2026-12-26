-- YallA Now: sample data for development.
-- All hotels are fictional. Photos are random placeholders from picsum.photos.
-- Safe to re-run: rows are matched on hotel slug, amenity code and names.

-- ─── Amenities ─────────────────────────────────────────────────────────────────
insert into public.amenities (code, name, scope, icon) values
  ('wifi',            'Free Wi-Fi',          'hotel', 'wifi'),
  ('pool',            'Swimming pool',       'hotel', 'waves'),
  ('gym',             'Fitness centre',      'hotel', 'dumbbell'),
  ('spa',             'Spa',                 'hotel', 'sparkles'),
  ('parking',         'Free parking',        'hotel', 'car'),
  ('airport_shuttle', 'Airport shuttle',     'hotel', 'bus'),
  ('restaurant',      'Restaurant',          'hotel', 'utensils'),
  ('beach',           'Private beach',       'hotel', 'umbrella'),
  ('family',          'Family friendly',     'hotel', 'baby'),
  ('air_con',         'Air conditioning',    'room',  'snowflake'),
  ('minibar',         'Minibar',             'room',  'wine'),
  ('balcony',         'Balcony',             'room',  'door-open'),
  ('sea_view',        'Sea view',            'room',  'eye'),
  ('kitchenette',     'Kitchenette',         'room',  'cooking-pot'),
  ('bathtub',         'Bathtub',             'room',  'bath'),
  ('workspace',       'Work desk',           'room',  'laptop')
on conflict (code) do nothing;

-- ─── Hotels ────────────────────────────────────────────────────────────────────
insert into public.hotels (name, slug, description, address, city, country, latitude, longitude, star_rating, check_in_time, check_out_time, currency, phone, email) values
  ('Palm Crescent Resort', 'palm-crescent-resort',
   'Beachfront resort with three pools, a private beach and family suites, 20 minutes from the airport.',
   'Crescent Road 12, Jumeirah', 'Dubai', 'United Arab Emirates', 25.1124, 55.1390, 5, '15:00', '12:00', 'AED', '+971 4 000 0101', 'stay@palmcrescent.example'),
  ('Marina Loft Hotel', 'marina-loft-hotel',
   'Modern rooms above the marina promenade, a rooftop pool and an easy walk to the metro.',
   'Marina Walk 48', 'Dubai', 'United Arab Emirates', 25.0805, 55.1403, 4, '14:00', '12:00', 'AED', '+971 4 000 0202', 'hello@marinaloft.example'),
  ('Nile Garden Hotel', 'nile-garden-hotel',
   'Riverside garden hotel in Zamalek with Nile-view rooms and a quiet terrace restaurant.',
   '26 July Street, Zamalek', 'Cairo', 'Egypt', 30.0626, 31.2197, 4, '14:00', '12:00', 'EGP', '+20 2 0000 0303', 'reservations@nilegarden.example'),
  ('Citadel View Inn', 'citadel-view-inn',
   'Friendly budget inn near Al-Azhar Park, with a rooftop breakfast overlooking the old city.',
   'Salah Salem Street 9', 'Cairo', 'Egypt', 30.0410, 31.2620, 3, '13:00', '11:00', 'EGP', '+20 2 0000 0404', 'stay@citadelview.example'),
  ('Rainbow Street Boutique', 'rainbow-street-boutique',
   'Restored stone house with twelve rooms on Jabal Amman, steps from cafés and the Citadel.',
   'Rainbow Street 31, Jabal Amman', 'Amman', 'Jordan', 31.9512, 35.9263, 4, '14:00', '12:00', 'JOD', '+962 6 000 0505', 'hello@rainbowboutique.example'),
  ('Bosphorus Terrace Hotel', 'bosphorus-terrace-hotel',
   'Waterfront hotel in Beşiktaş with a spa, a terrace bar and rooms looking across to Asia.',
   'Çırağan Caddesi 70, Beşiktaş', 'Istanbul', 'Türkiye', 41.0438, 29.0094, 5, '15:00', '12:00', 'EUR', '+90 212 000 0606', 'stay@bosphorusterrace.example'),
  ('Medina Courtyard Riad', 'medina-courtyard-riad',
   'Eight-room riad around a tiled courtyard with a plunge pool, ten minutes on foot from the main square.',
   'Derb Sidi Bouloukat 15, Medina', 'Marrakech', 'Morocco', 31.6258, -7.9891, 4, '14:00', '11:00', 'MAD', '+212 524 000 707', 'riad@medinacourtyard.example')
on conflict (slug) do nothing;

-- ─── Room types ────────────────────────────────────────────────────────────────
insert into public.room_types (hotel_id, name, description, max_adults, max_children, bed_configuration, size_sqm, total_rooms)
select h.id, v.name, v.description, v.max_adults, v.max_children, v.beds, v.size_sqm, v.total_rooms
from (values
  ('palm-crescent-resort',    'Deluxe Sea View',     'Balcony over the beach and the Gulf.',            2, 1, '1 king',             45.0, 40),
  ('palm-crescent-resort',    'Family Suite',        'Two connected rooms with a lounge.',              2, 3, '1 king + 2 single',  80.0, 12),
  ('palm-crescent-resort',    'Beach Villa',         'Private villa with its own plunge pool.',         4, 2, '2 king',            160.0,  4),
  ('marina-loft-hotel',       'Loft King',           'Open-plan room with floor-to-ceiling windows.',   2, 0, '1 king',             32.0, 30),
  ('marina-loft-hotel',       'Marina Twin',         'Twin beds and a marina view.',                    2, 1, '2 single',           30.0, 20),
  ('nile-garden-hotel',       'Garden Double',       'Ground-floor room opening onto the garden.',      2, 1, '1 queen',            28.0, 25),
  ('nile-garden-hotel',       'Nile View King',      'Upper-floor room facing the river.',              2, 1, '1 king',             34.0, 15),
  ('citadel-view-inn',        'Standard Double',     'Simple, bright room with a fan and A/C.',         2, 0, '1 double',           18.0, 14),
  ('citadel-view-inn',        'Triple Room',         'Three single beds, good for friends.',            3, 0, '3 single',           24.0,  6),
  ('rainbow-street-boutique', 'Classic Room',        'Stone walls, local textiles, city view.',         2, 0, '1 queen',            22.0,  8),
  ('rainbow-street-boutique', 'Terrace Suite',       'Private terrace overlooking old Amman.',          2, 1, '1 king',             40.0,  4),
  ('bosphorus-terrace-hotel', 'Superior City View',  'Calm room facing the old town hills.',            2, 1, '1 king',             30.0, 35),
  ('bosphorus-terrace-hotel', 'Bosphorus View King', 'Water view across to the Asian shore.',           2, 1, '1 king',             36.0, 20),
  ('bosphorus-terrace-hotel', 'Junior Suite',        'Sitting area and a deep bathtub by the window.',  3, 1, '1 king + sofa bed',  55.0,  8),
  ('medina-courtyard-riad',   'Courtyard Room',      'Opens onto the tiled courtyard.',                 2, 1, '1 queen',            20.0,  5),
  ('medina-courtyard-riad',   'Rooftop Suite',       'Top-floor suite with a view of the Atlas.',       2, 2, '1 king + 1 single',  38.0,  3)
) as v(slug, name, description, max_adults, max_children, beds, size_sqm, total_rooms)
join public.hotels h on h.slug = v.slug
where not exists (select 1 from public.room_types rt where rt.hotel_id = h.id and rt.name = v.name);

-- ─── Booking options (rate plans) ──────────────────────────────────────────────
insert into public.rate_plans (room_type_id, name, price_per_night, breakfast_included, is_refundable, free_cancellation_hours, source, external_booking_url)
select rt.id, v.plan, v.price, v.breakfast, v.refundable, v.cancel_hours, v.source, v.url
from (values
  ('palm-crescent-resort',    'Deluxe Sea View',     'Room only, non-refundable',        950.00, false, false, null::int, 'direct', null),
  ('palm-crescent-resort',    'Deluxe Sea View',     'Breakfast, free cancellation',    1150.00, true,  true,  48,        'direct', null),
  ('palm-crescent-resort',    'Family Suite',        'Breakfast, free cancellation',    1900.00, true,  true,  72,        'direct', null),
  ('palm-crescent-resort',    'Beach Villa',         'Half board, free cancellation',   4200.00, true,  true,  168,       'direct', null),
  ('marina-loft-hotel',       'Loft King',           'Room only, free cancellation',     620.00, false, true,  24,        'direct', null),
  ('marina-loft-hotel',       'Loft King',           'Partner deal with breakfast',      640.00, true,  false, null,      'TravelPartner', 'https://partner.example/marina-loft'),
  ('marina-loft-hotel',       'Marina Twin',         'Room only, free cancellation',     580.00, false, true,  24,        'direct', null),
  ('nile-garden-hotel',       'Garden Double',       'Breakfast, free cancellation',    4200.00, true,  true,  24,        'direct', null),
  ('nile-garden-hotel',       'Nile View King',      'Room only, non-refundable',       4800.00, false, false, null,      'direct', null),
  ('nile-garden-hotel',       'Nile View King',      'Breakfast, free cancellation',    5600.00, true,  true,  48,        'direct', null),
  ('citadel-view-inn',        'Standard Double',     'Breakfast, free cancellation',    1600.00, true,  true,  24,        'direct', null),
  ('citadel-view-inn',        'Triple Room',         'Breakfast, free cancellation',    2300.00, true,  true,  24,        'direct', null),
  ('rainbow-street-boutique', 'Classic Room',        'Breakfast, free cancellation',      85.00, true,  true,  48,        'direct', null),
  ('rainbow-street-boutique', 'Terrace Suite',       'Breakfast, non-refundable',        130.00, true,  false, null,      'direct', null),
  ('rainbow-street-boutique', 'Terrace Suite',       'Breakfast, free cancellation',     150.00, true,  true,  72,        'direct', null),
  ('bosphorus-terrace-hotel', 'Superior City View',  'Room only, non-refundable',        180.00, false, false, null,      'direct', null),
  ('bosphorus-terrace-hotel', 'Superior City View',  'Breakfast, free cancellation',     220.00, true,  true,  48,        'direct', null),
  ('bosphorus-terrace-hotel', 'Bosphorus View King', 'Breakfast, free cancellation',     290.00, true,  true,  48,        'direct', null),
  ('bosphorus-terrace-hotel', 'Junior Suite',        'Breakfast, free cancellation',     420.00, true,  true,  72,        'direct', null),
  ('medina-courtyard-riad',   'Courtyard Room',      'Breakfast, free cancellation',    1100.00, true,  true,  72,        'direct', null),
  ('medina-courtyard-riad',   'Rooftop Suite',       'Half board, free cancellation',   1950.00, true,  true,  72,        'direct', null)
) as v(slug, room, plan, price, breakfast, refundable, cancel_hours, source, url)
join public.hotels h      on h.slug = v.slug
join public.room_types rt on rt.hotel_id = h.id and rt.name = v.room
where not exists (select 1 from public.rate_plans rp where rp.room_type_id = rt.id and rp.name = v.plan);

-- ─── Hotel amenities ───────────────────────────────────────────────────────────
insert into public.hotel_amenities (hotel_id, amenity_id)
select h.id, a.id
from (values
  ('palm-crescent-resort',    array['wifi','pool','gym','spa','parking','airport_shuttle','restaurant','beach','family']),
  ('marina-loft-hotel',       array['wifi','pool','gym','restaurant']),
  ('nile-garden-hotel',       array['wifi','restaurant','airport_shuttle','family']),
  ('citadel-view-inn',        array['wifi','restaurant']),
  ('rainbow-street-boutique', array['wifi','restaurant']),
  ('bosphorus-terrace-hotel', array['wifi','gym','spa','restaurant']),
  ('medina-courtyard-riad',   array['wifi','pool','restaurant','airport_shuttle'])
) as v(slug, codes)
join public.hotels h on h.slug = v.slug
cross join lateral unnest(v.codes) as c(code)
join public.amenities a on a.code = c.code
on conflict do nothing;

-- ─── Room amenities ────────────────────────────────────────────────────────────
insert into public.room_type_amenities (room_type_id, amenity_id)
select rt.id, a.id
from (values
  ('palm-crescent-resort',    'Deluxe Sea View',     array['air_con','minibar','balcony','sea_view','bathtub']),
  ('palm-crescent-resort',    'Family Suite',        array['air_con','minibar','balcony','kitchenette']),
  ('palm-crescent-resort',    'Beach Villa',         array['air_con','minibar','sea_view','kitchenette','bathtub']),
  ('marina-loft-hotel',       'Loft King',           array['air_con','minibar','workspace']),
  ('marina-loft-hotel',       'Marina Twin',         array['air_con','workspace']),
  ('nile-garden-hotel',       'Garden Double',       array['air_con','minibar']),
  ('nile-garden-hotel',       'Nile View King',      array['air_con','minibar','balcony','workspace']),
  ('citadel-view-inn',        'Standard Double',     array['air_con']),
  ('citadel-view-inn',        'Triple Room',         array['air_con']),
  ('rainbow-street-boutique', 'Classic Room',        array['air_con','workspace']),
  ('rainbow-street-boutique', 'Terrace Suite',       array['air_con','balcony','bathtub']),
  ('bosphorus-terrace-hotel', 'Superior City View',  array['air_con','minibar','workspace']),
  ('bosphorus-terrace-hotel', 'Bosphorus View King', array['air_con','minibar','sea_view','workspace']),
  ('bosphorus-terrace-hotel', 'Junior Suite',        array['air_con','minibar','sea_view','bathtub']),
  ('medina-courtyard-riad',   'Courtyard Room',      array['air_con']),
  ('medina-courtyard-riad',   'Rooftop Suite',       array['air_con','balcony','bathtub'])
) as v(slug, room, codes)
join public.hotels h      on h.slug = v.slug
join public.room_types rt on rt.hotel_id = h.id and rt.name = v.room
cross join lateral unnest(v.codes) as c(code)
join public.amenities a on a.code = c.code
on conflict do nothing;

-- ─── Photos (placeholders) ─────────────────────────────────────────────────────
-- Three hotel photos each, plus one per room type.
insert into public.hotel_images (hotel_id, room_type_id, url, caption, sort_order)
select h.id, null, 'https://picsum.photos/seed/' || h.slug || '-' || n || '/1200/800', h.name, n
from public.hotels h
cross join generate_series(0, 2) as n
where not exists (select 1 from public.hotel_images i where i.hotel_id = h.id and i.room_type_id is null);

insert into public.hotel_images (hotel_id, room_type_id, url, caption, sort_order)
select rt.hotel_id, rt.id, 'https://picsum.photos/seed/' || rt.id || '/1200/800', rt.name, 0
from public.room_types rt
where not exists (select 1 from public.hotel_images i where i.room_type_id = rt.id);
