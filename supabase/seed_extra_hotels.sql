-- Three sample (fictional) hotels that another tool added straight to the database on 2026-12-21.
-- Exported here so the repo can rebuild the whole catalog. Run after seed.sql. Idempotent.

insert into public.amenities (code, name, icon, scope)
values ('breakfast', 'Breakfast', 'coffee', 'hotel')
on conflict (code) do nothing;

insert into public.hotels (id, slug, name, description, address, city, country, star_rating, currency, check_in_time, check_out_time, is_published) values
  ('2d7e7896-e99d-40f0-be80-6bd714e562ec', 'nile-breeze-cairo', 'Nile Breeze Hotel', 'A bright, comfortable stay in the heart of Cairo.', 'Zamalek', 'Cairo', 'Egypt', 5, 'EGP', '15:00', '11:00', true),
  ('074a7934-cfba-444f-b596-d90c1e83f9b8', 'tide-house-el-gouna', 'Tide House Resort', 'A relaxed beach resort with a pool and restaurant.', 'El Gouna', 'Hurghada', 'Egypt', 5, 'EGP', '15:00', '11:00', true),
  ('93c6c020-f49a-42e2-bacf-23d1d3980a53', 'dar-fayrouz-dahab', 'Dar Fayrouz Boutique', 'A cozy boutique escape with sea views and spa.', 'Dahab', 'South Sinai', 'Egypt', 4, 'EGP', '15:00', '11:00', true)
on conflict (slug) do update set
  name = excluded.name, description = excluded.description, address = excluded.address, city = excluded.city,
  country = excluded.country, star_rating = excluded.star_rating, currency = excluded.currency;

insert into public.room_types (id, hotel_id, name, description, max_adults, max_children, total_rooms) values
  ('1b619347-b020-47e9-a25b-27788f214457', '2d7e7896-e99d-40f0-be80-6bd714e562ec', 'Deluxe Room', 'Comfortable room with modern amenities', 2, 0, 12),
  ('f217e009-de10-4591-8c87-b774aed102c7', '074a7934-cfba-444f-b596-d90c1e83f9b8', 'Sea View Room', 'Bright room near the beach', 2, 0, 10),
  ('615213aa-76c8-4a0f-b782-c7c58b4bd1a5', '93c6c020-f49a-42e2-bacf-23d1d3980a53', 'Boutique Suite', 'Relaxing suite with sea views', 2, 0, 8)
on conflict (id) do nothing;

insert into public.rate_plans (id, room_type_id, name, price_per_night, breakfast_included, is_refundable, source, is_active) values
  ('4d53caa8-4776-4970-9a36-d4662db2c505', '1b619347-b020-47e9-a25b-27788f214457', 'Best available', 2450, true, true, 'direct', true),
  ('3d996a67-c14b-4af2-a28a-a6d23a5e78d2', 'f217e009-de10-4591-8c87-b774aed102c7', 'Best available', 3100, false, true, 'direct', true),
  ('7fdfeb94-8a72-4c9b-a63a-7592228cc08c', '615213aa-76c8-4a0f-b782-c7c58b4bd1a5', 'Best available', 1890, true, true, 'direct', true)
on conflict (id) do nothing;

insert into public.hotel_amenities (hotel_id, amenity_id)
select h.id, a.id
from (values
  ('nile-breeze-cairo', 'pool'), ('nile-breeze-cairo', 'breakfast'), ('nile-breeze-cairo', 'wifi'),
  ('tide-house-el-gouna', 'pool'), ('tide-house-el-gouna', 'beach'), ('tide-house-el-gouna', 'restaurant'),
  ('dar-fayrouz-dahab', 'breakfast'), ('dar-fayrouz-dahab', 'sea_view'), ('dar-fayrouz-dahab', 'spa')
) as x(slug, code)
join public.hotels h on h.slug = x.slug
join public.amenities a on a.code = x.code
on conflict do nothing;

insert into public.hotel_images (id, hotel_id, room_type_id, url, caption, sort_order) values
  ('17423755-72e6-491b-a008-81b9d6e21e17', '2d7e7896-e99d-40f0-be80-6bd714e562ec', null, 'https://picsum.photos/seed/nile-breeze-cairo-0/1200/800', 'Nile Breeze Hotel', 0),
  ('3df70c3c-0ac2-489a-a3ee-f505f425fa38', '2d7e7896-e99d-40f0-be80-6bd714e562ec', null, 'https://picsum.photos/seed/nile-breeze-cairo-1/1200/800', 'Nile Breeze Hotel', 1),
  ('0ed78a66-dabf-473d-a7a6-1e14a6670816', '2d7e7896-e99d-40f0-be80-6bd714e562ec', null, 'https://picsum.photos/seed/nile-breeze-cairo-2/1200/800', 'Nile Breeze Hotel', 2),
  ('85ce7221-3102-4da2-9dc4-f1b2a1217430', '2d7e7896-e99d-40f0-be80-6bd714e562ec', '1b619347-b020-47e9-a25b-27788f214457', 'https://picsum.photos/seed/1b619347-b020-47e9-a25b-27788f214457/1200/800', 'Deluxe Room', 0),
  ('38f8176c-aa67-43b5-896a-379b070926e0', '074a7934-cfba-444f-b596-d90c1e83f9b8', null, 'https://picsum.photos/seed/tide-house-el-gouna-0/1200/800', 'Tide House Resort', 0),
  ('d4d36a5d-8b4b-4155-8007-724720a05d16', '074a7934-cfba-444f-b596-d90c1e83f9b8', null, 'https://picsum.photos/seed/tide-house-el-gouna-1/1200/800', 'Tide House Resort', 1),
  ('7d44b9c8-6cf0-41f3-a5c2-e5098a872ee4', '074a7934-cfba-444f-b596-d90c1e83f9b8', null, 'https://picsum.photos/seed/tide-house-el-gouna-2/1200/800', 'Tide House Resort', 2),
  ('d4c320c3-5a27-41f0-915b-43b414dd7d81', '074a7934-cfba-444f-b596-d90c1e83f9b8', 'f217e009-de10-4591-8c87-b774aed102c7', 'https://picsum.photos/seed/f217e009-de10-4591-8c87-b774aed102c7/1200/800', 'Sea View Room', 0),
  ('dc6f74bf-95f0-4be7-b013-f143807e2724', '93c6c020-f49a-42e2-bacf-23d1d3980a53', null, 'https://picsum.photos/seed/dar-fayrouz-dahab-0/1200/800', 'Dar Fayrouz Boutique', 0),
  ('e5fb4d81-d799-4f42-834d-6d365f184c0f', '93c6c020-f49a-42e2-bacf-23d1d3980a53', null, 'https://picsum.photos/seed/dar-fayrouz-dahab-1/1200/800', 'Dar Fayrouz Boutique', 1),
  ('0ae4ca0a-a3a8-4a1e-a54c-43c0aec6ee8d', '93c6c020-f49a-42e2-bacf-23d1d3980a53', null, 'https://picsum.photos/seed/dar-fayrouz-dahab-2/1200/800', 'Dar Fayrouz Boutique', 2),
  ('2490316d-072b-4dde-bb5b-51c41c190a82', '93c6c020-f49a-42e2-bacf-23d1d3980a53', '615213aa-76c8-4a0f-b782-c7c58b4bd1a5', 'https://picsum.photos/seed/615213aa-76c8-4a0f-b782-c7c58b4bd1a5/1200/800', 'Boutique Suite', 0)
on conflict (id) do nothing;
