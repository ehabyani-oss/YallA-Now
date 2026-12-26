-- Link a hotel to its Tripadvisor listing.
-- The Location ID is the number after "-d" in the hotel's Tripadvisor URL, for example
-- https://www.tripadvisor.com/Hotel_Review-g295424-d302458-Reviews-... -> 302458.
-- Tripadvisor's terms allow caching only the Location ID; ratings, reviews and photos are fetched live
-- by the `tripadvisor` Edge Function and are never stored.
alter table public.hotels
  add column tripadvisor_location_id text
  constraint hotels_tripadvisor_location_id_digits check (tripadvisor_location_id ~ '^[0-9]{1,12}$');

comment on column public.hotels.tripadvisor_location_id is
  'Tripadvisor Location ID (digits). The only Tripadvisor data we may store; everything else is fetched live.';
