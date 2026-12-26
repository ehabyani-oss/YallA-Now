-- YallA Now: initial schema
-- Catalog (hotels, rooms, rate plans, amenities, images) is publicly readable.
-- Bookings are created and cancelled only through functions that price the stay
-- and check availability on the server; clients never write bookings directly.

-- ─── Types and helpers ─────────────────────────────────────────────────────────

create type public.booking_status as enum ('pending', 'confirmed', 'cancelled', 'completed');
create type public.amenity_scope  as enum ('hotel', 'room');

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ─── Profiles ──────────────────────────────────────────────────────────────────

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  phone      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─── Hotels and rooms ──────────────────────────────────────────────────────────

create table public.hotels (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  slug           text not null unique,
  description    text,
  address        text,
  city           text not null,
  country        text not null,
  latitude       double precision check (latitude between -90 and 90),
  longitude      double precision check (longitude between -180 and 180),
  star_rating    smallint check (star_rating between 1 and 5),
  check_in_time  time not null default '15:00',
  check_out_time time not null default '11:00',
  currency       char(3) not null default 'USD',
  phone          text,
  email          text,
  website        text,
  is_published   boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index hotels_city_idx    on public.hotels (lower(city));
create index hotels_country_idx on public.hotels (lower(country));

create table public.room_types (
  id                uuid primary key default gen_random_uuid(),
  hotel_id          uuid not null references public.hotels (id) on delete cascade,
  name              text not null,
  description       text,
  max_adults        smallint not null default 2 check (max_adults > 0),
  max_children      smallint not null default 0 check (max_children >= 0),
  bed_configuration text,                          -- e.g. '1 king' or '2 queen'
  size_sqm          numeric(6, 1) check (size_sqm > 0),
  total_rooms       integer not null check (total_rooms >= 0),  -- inventory of this type
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index room_types_hotel_id_idx on public.room_types (hotel_id);

-- A bookable option for a room type: the thing users compare
-- (e.g. "Room only, non-refundable" vs "Breakfast included, free cancellation").
create table public.rate_plans (
  id                      uuid primary key default gen_random_uuid(),
  room_type_id            uuid not null references public.room_types (id) on delete cascade,
  name                    text not null,
  price_per_night         numeric(10, 2) not null check (price_per_night >= 0),
  breakfast_included      boolean not null default false,
  is_refundable           boolean not null default true,
  free_cancellation_hours integer check (free_cancellation_hours >= 0),  -- hours before check-in
  source                  text not null default 'direct',  -- 'direct' or a partner name
  external_booking_url    text,                            -- set when source is a partner
  is_active               boolean not null default true,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create index rate_plans_room_type_id_idx on public.rate_plans (room_type_id);

-- ─── Amenities and images ──────────────────────────────────────────────────────

create table public.amenities (
  id    uuid primary key default gen_random_uuid(),
  code  text not null unique,      -- stable key, e.g. 'wifi', 'pool'
  name  text not null,
  scope public.amenity_scope not null,
  icon  text
);

create table public.hotel_amenities (
  hotel_id   uuid not null references public.hotels (id) on delete cascade,
  amenity_id uuid not null references public.amenities (id) on delete cascade,
  primary key (hotel_id, amenity_id)
);
create index hotel_amenities_amenity_id_idx on public.hotel_amenities (amenity_id);

create table public.room_type_amenities (
  room_type_id uuid not null references public.room_types (id) on delete cascade,
  amenity_id   uuid not null references public.amenities (id) on delete cascade,
  primary key (room_type_id, amenity_id)
);
create index room_type_amenities_amenity_id_idx on public.room_type_amenities (amenity_id);

-- room_type_id null = a photo of the hotel itself.
create table public.hotel_images (
  id           uuid primary key default gen_random_uuid(),
  hotel_id     uuid not null references public.hotels (id) on delete cascade,
  room_type_id uuid references public.room_types (id) on delete cascade,
  url          text not null,
  caption      text,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index hotel_images_hotel_id_idx     on public.hotel_images (hotel_id, sort_order);
create index hotel_images_room_type_id_idx on public.hotel_images (room_type_id);

-- ─── Bookings ──────────────────────────────────────────────────────────────────

create table public.bookings (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid references auth.users (id) on delete set null,
  hotel_id         uuid not null references public.hotels (id) on delete restrict,
  room_type_id     uuid not null references public.room_types (id) on delete restrict,
  rate_plan_id     uuid not null references public.rate_plans (id) on delete restrict,
  check_in         date not null,
  check_out        date not null,
  adults           smallint not null check (adults > 0),
  children         smallint not null default 0 check (children >= 0),
  rooms            smallint not null default 1 check (rooms > 0),
  nightly_price    numeric(10, 2) not null,   -- price snapshot at booking time
  total_price      numeric(12, 2) not null,
  currency         char(3) not null,
  status           public.booking_status not null default 'pending',
  guest_name       text not null,
  guest_email      text not null,
  special_requests text,
  cancelled_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint bookings_dates_check check (check_out > check_in)
);
create index bookings_user_id_idx      on public.bookings (user_id, check_in desc);
create index bookings_availability_idx on public.bookings (room_type_id, check_in, check_out)
  where status in ('pending', 'confirmed');
create index bookings_hotel_id_idx     on public.bookings (hotel_id);
create index bookings_rate_plan_id_idx on public.bookings (rate_plan_id);

-- ─── Reviews and favorites ─────────────────────────────────────────────────────

create table public.reviews (
  id         uuid primary key default gen_random_uuid(),
  hotel_id   uuid not null references public.hotels (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  rating     smallint not null check (rating between 1 and 5),
  title      text,
  body       text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviews_hotel_id_idx on public.reviews (hotel_id, created_at desc);
create index reviews_user_id_idx  on public.reviews (user_id);

create table public.favorites (
  user_id    uuid not null references auth.users (id) on delete cascade,
  hotel_id   uuid not null references public.hotels (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, hotel_id)
);
create index favorites_hotel_id_idx on public.favorites (hotel_id);

-- ─── updated_at triggers ───────────────────────────────────────────────────────

create trigger set_updated_at before update on public.profiles   for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.hotels     for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.room_types for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.rate_plans for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.bookings   for each row execute function public.set_updated_at();
create trigger set_updated_at before update on public.reviews    for each row execute function public.set_updated_at();

-- ─── Hotel summary view (cards in search results) ──────────────────────────────

create view public.hotel_summaries
with (security_invoker = true) as
select
  h.id,
  h.name,
  h.slug,
  h.city,
  h.country,
  h.star_rating,
  h.currency,
  (select i.url from public.hotel_images i
    where i.hotel_id = h.id and i.room_type_id is null
    order by i.sort_order limit 1)                               as cover_image_url,
  (select min(rp.price_per_night) from public.rate_plans rp
    join public.room_types rt on rt.id = rp.room_type_id
    where rt.hotel_id = h.id and rp.is_active)                   as min_price_per_night,
  (select round(avg(r.rating), 1) from public.reviews r where r.hotel_id = h.id) as avg_rating,
  (select count(*) from public.reviews r where r.hotel_id = h.id)                as review_count
from public.hotels h
where h.is_published;

-- ─── Availability, search and booking functions ────────────────────────────────

-- Rooms of a type still free on every night of [check_in, check_out).
-- Internal: only called by the functions below.
create function public.rooms_available(p_room_type_id uuid, p_check_in date, p_check_out date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select rt.total_rooms - coalesce(max(booked.qty), 0)::integer
  from public.room_types rt
  left join lateral (
    select n.night, sum(b.rooms) as qty
    from generate_series(p_check_in, p_check_out - 1, interval '1 day') as n(night)
    join public.bookings b
      on b.room_type_id = rt.id
     and b.status in ('pending', 'confirmed')
     and n.night >= b.check_in
     and n.night <  b.check_out
    group by n.night
  ) booked on true
  where rt.id = p_room_type_id
  group by rt.total_rooms;
$$;

-- Every bookable option (rate plan) that fits the party and has rooms free
-- for the whole stay, cheapest first. p_city null = all cities.
create function public.search_available_rooms(
  p_check_in  date,
  p_check_out date,
  p_city      text    default null,
  p_adults    integer default 2,
  p_children  integer default 0,
  p_rooms     integer default 1
)
returns table (
  hotel_id                uuid,
  hotel_name              text,
  hotel_slug              text,
  city                    text,
  star_rating             smallint,
  room_type_id            uuid,
  room_type_name          text,
  rate_plan_id            uuid,
  rate_plan_name          text,
  breakfast_included      boolean,
  is_refundable           boolean,
  free_cancellation_hours integer,
  source                  text,
  external_booking_url    text,
  nightly_price           numeric,
  nights                  integer,
  total_price             numeric,
  currency                char(3),
  rooms_left              integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_check_out <= p_check_in then
    raise exception 'check_out must be after check_in';
  end if;
  if p_check_out - p_check_in > 30 then
    raise exception 'stays are limited to 30 nights';
  end if;
  if p_adults < 1 or p_children < 0 or p_rooms < 1 then
    raise exception 'invalid party size';
  end if;

  return query
  with candidates as (
    select h.id as h_id, h.name as h_name, h.slug, h.city as h_city, h.star_rating as h_stars, h.currency as h_currency,
           rt.id as rt_id, rt.name as rt_name,
           public.rooms_available(rt.id, p_check_in, p_check_out) as free
    from public.hotels h
    join public.room_types rt on rt.hotel_id = h.id
    where h.is_published
      and (p_city is null or lower(h.city) = lower(p_city))
      and rt.max_adults * p_rooms >= p_adults
      and (rt.max_adults + rt.max_children) * p_rooms >= p_adults + p_children
  )
  select c.h_id, c.h_name, c.slug, c.h_city, c.h_stars,
         c.rt_id, c.rt_name,
         rp.id, rp.name, rp.breakfast_included, rp.is_refundable, rp.free_cancellation_hours,
         rp.source, rp.external_booking_url,
         rp.price_per_night,
         (p_check_out - p_check_in),
         rp.price_per_night * (p_check_out - p_check_in) * p_rooms,
         c.h_currency,
         c.free
  from candidates c
  join public.rate_plans rp on rp.room_type_id = c.rt_id and rp.is_active
  where c.free >= p_rooms
  order by 17, c.h_name;
end;
$$;

-- Books a direct rate plan for the signed-in user. Price and availability are
-- worked out here, under a lock on the room type, so two people can't take the last room.
create function public.create_booking(
  p_rate_plan_id     uuid,
  p_check_in         date,
  p_check_out        date,
  p_adults           integer,
  p_children         integer default 0,
  p_rooms            integer default 1,
  p_guest_name       text    default null,
  p_guest_email      text    default null,
  p_special_requests text    default null
)
returns public.bookings
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_plan    public.rate_plans;
  v_room    public.room_types;
  v_hotel   public.hotels;
  v_nights  integer := p_check_out - p_check_in;
  v_name    text;
  v_email   text;
  v_booking public.bookings;
begin
  if v_uid is null then
    raise exception 'you must be signed in to book';
  end if;
  if p_check_in < current_date then
    raise exception 'check_in cannot be in the past';
  end if;
  if v_nights < 1 or v_nights > 30 then
    raise exception 'stay must be between 1 and 30 nights';
  end if;
  if p_adults < 1 or coalesce(p_children, 0) < 0 or p_rooms < 1 then
    raise exception 'invalid party size';
  end if;

  select * into v_plan from public.rate_plans where id = p_rate_plan_id and is_active;
  if not found then
    raise exception 'rate plan not found';
  end if;
  if v_plan.source <> 'direct' then
    raise exception 'this option is booked on the partner site';
  end if;

  -- Serialises bookings for this room type.
  select * into v_room from public.room_types where id = v_plan.room_type_id for update;
  select * into v_hotel from public.hotels where id = v_room.hotel_id and is_published;
  if not found then
    raise exception 'hotel not available';
  end if;

  if v_room.max_adults * p_rooms < p_adults
     or (v_room.max_adults + v_room.max_children) * p_rooms < p_adults + coalesce(p_children, 0) then
    raise exception 'too many guests for this room';
  end if;
  if public.rooms_available(v_room.id, p_check_in, p_check_out) < p_rooms then
    raise exception 'not enough rooms available for these dates';
  end if;

  v_name  := coalesce(nullif(trim(p_guest_name), ''),  (select full_name from public.profiles where id = v_uid));
  v_email := coalesce(nullif(trim(p_guest_email), ''), (select email from auth.users where id = v_uid));
  if v_name is null or v_email is null then
    raise exception 'guest name and email are required';
  end if;

  insert into public.bookings (
    user_id, hotel_id, room_type_id, rate_plan_id, check_in, check_out,
    adults, children, rooms, nightly_price, total_price, currency,
    guest_name, guest_email, special_requests
  ) values (
    v_uid, v_hotel.id, v_room.id, v_plan.id, p_check_in, p_check_out,
    p_adults, coalesce(p_children, 0), p_rooms, v_plan.price_per_night,
    v_plan.price_per_night * v_nights * p_rooms, v_hotel.currency,
    v_name, v_email, p_special_requests
  )
  returning * into v_booking;

  return v_booking;
end;
$$;

-- Cancels one of the signed-in user's upcoming bookings.
create function public.cancel_booking(p_booking_id uuid)
returns public.bookings
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings;
begin
  update public.bookings
     set status = 'cancelled', cancelled_at = now()
   where id = p_booking_id
     and user_id = auth.uid()
     and status in ('pending', 'confirmed')
     and check_in > current_date
  returning * into v_booking;

  if not found then
    raise exception 'booking not found or can no longer be cancelled';
  end if;
  return v_booking;
end;
$$;

-- ─── Function permissions ──────────────────────────────────────────────────────

revoke execute on function public.handle_new_user()                                 from public, anon, authenticated;
revoke execute on function public.rooms_available(uuid, date, date)                 from public, anon, authenticated;
revoke execute on function public.create_booking(uuid, date, date, integer, integer, integer, text, text, text) from public, anon;
revoke execute on function public.cancel_booking(uuid)                              from public, anon;
grant  execute on function public.create_booking(uuid, date, date, integer, integer, integer, text, text, text) to authenticated;
grant  execute on function public.cancel_booking(uuid)                              to authenticated;
grant  execute on function public.search_available_rooms(date, date, text, integer, integer, integer) to anon, authenticated;

-- ─── Row level security ────────────────────────────────────────────────────────

alter table public.profiles            enable row level security;
alter table public.hotels              enable row level security;
alter table public.room_types          enable row level security;
alter table public.rate_plans          enable row level security;
alter table public.amenities           enable row level security;
alter table public.hotel_amenities     enable row level security;
alter table public.room_type_amenities enable row level security;
alter table public.hotel_images        enable row level security;
alter table public.bookings            enable row level security;
alter table public.reviews             enable row level security;
alter table public.favorites           enable row level security;

-- Catalog: anyone can read; only the service role (admin tools) writes.
create policy "Published hotels are public" on public.hotels
  for select to anon, authenticated using (is_published);
create policy "Room types are public" on public.room_types
  for select to anon, authenticated using (true);
create policy "Active rate plans are public" on public.rate_plans
  for select to anon, authenticated using (is_active);
create policy "Amenities are public" on public.amenities
  for select to anon, authenticated using (true);
create policy "Hotel amenities are public" on public.hotel_amenities
  for select to anon, authenticated using (true);
create policy "Room amenities are public" on public.room_type_amenities
  for select to anon, authenticated using (true);
create policy "Hotel images are public" on public.hotel_images
  for select to anon, authenticated using (true);

-- Profiles: your own only.
create policy "Users read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "Users update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Bookings: read your own; writes go through create_booking / cancel_booking.
create policy "Users read own bookings" on public.bookings
  for select to authenticated using ((select auth.uid()) = user_id);

-- Reviews: public; you can review a stay you've completed, once per booking.
create policy "Reviews are public" on public.reviews
  for select to anon, authenticated using (true);
create policy "Guests review completed stays" on public.reviews
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.bookings b
      where b.id = booking_id
        and b.user_id = (select auth.uid())
        and b.hotel_id = reviews.hotel_id
        and b.status in ('confirmed', 'completed')
        and b.check_out <= current_date
    )
  );
create policy "Users update own reviews" on public.reviews
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- Editing a review can change its text and rating, not which stay it's attached to.
revoke update on public.reviews from anon, authenticated;
grant  update (rating, title, body) on public.reviews to authenticated;
create policy "Users delete own reviews" on public.reviews
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Favorites: your own only.
create policy "Users read own favorites" on public.favorites
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users add own favorites" on public.favorites
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users remove own favorites" on public.favorites
  for delete to authenticated using ((select auth.uid()) = user_id);
