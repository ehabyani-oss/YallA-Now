-- Server-side hotel search, so the app no longer loads every hotel into the browser.
-- search_hotels filters, sorts and pages on the server and returns 20 hotel ids at a time with each one's cheapest offer.

create extension if not exists pg_trgm with schema extensions;

alter table public.hotels
  add column if not exists osm_ref text unique
    check (osm_ref ~ '^(node|way|relation)/[0-9]{1,12}$'),
  add column if not exists search_text text
    generated always as (lower(name || ' ' || city || ' ' || country || ' ' || coalesce(address, ''))) stored;

comment on column public.hotels.osm_ref is 'OpenStreetMap element (type/id) for hotels imported from OSM; used to update them on re-import.';

update public.hotels
set osm_ref = substring(description from '^Listed from OpenStreetMap \(((?:node|way|relation)/[0-9]+)\)')
where osm_ref is null and description like 'Listed from OpenStreetMap (%';

create index if not exists hotels_search_text_trgm on public.hotels using gin (search_text extensions.gin_trgm_ops);
create index if not exists hotels_city_idx on public.hotels (city) where is_published;

-- Cities with published hotels, for the Destinations section and the destination suggestions.
create or replace view public.hotel_city_counts with (security_invoker = true) as
  select city, country, count(*)::int as hotels
  from public.hotels
  where is_published
  group by city, country;
grant select on public.hotel_city_counts to anon, authenticated;

create or replace function public.hotel_has_amenity(p_hotel uuid, p_codes text[])
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.hotel_amenities ha join public.amenities a on a.id = ha.amenity_id
    where ha.hotel_id = p_hotel and a.code = any (p_codes)
  ) or exists (
    select 1 from public.room_types rt
    join public.room_type_amenities ra on ra.room_type_id = rt.id
    join public.amenities a on a.id = ra.amenity_id
    where rt.hotel_id = p_hotel and a.code = any (p_codes)
  );
$$;

create or replace function public.search_hotels(
  p_check_in  date,
  p_check_out date,
  p_adults    integer default 2,
  p_children  integer default 0,
  p_rooms     integer default 1,
  p_terms     text[]  default null,   -- any of these must appear in name, city, country or address
  p_filter    text    default 'all',  -- all | pool | beach | breakfast | free-cancel | stars
  p_sort      text    default 'price-asc', -- price-asc | price-desc | stars
  p_limit     integer default 20,
  p_offset    integer default 0
)
returns table (hotel_id uuid, best_offer jsonb, total_count bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  with offers as (
    select * from public.search_available_rooms(p_check_in, p_check_out, null, p_adults, p_children, p_rooms)
  ),
  best as (
    select distinct on (o.hotel_id) o.hotel_id, o.nightly_price,
      jsonb_build_object('rate_plan_id', o.rate_plan_id, 'nightly_price', o.nightly_price, 'total_price', o.total_price,
                         'nights', o.nights, 'currency', o.currency) as offer
    from offers o
    order by o.hotel_id, o.nightly_price
  ),
  flags as (
    select o.hotel_id, bool_or(o.breakfast_included) as breakfast, bool_or(o.is_refundable) as refundable
    from offers o group by o.hotel_id
  ),
  terms as (
    select '%' || replace(replace(replace(lower(trim(x)), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
    from unnest(coalesce(p_terms, '{}'::text[])) as x
    where length(trim(x)) > 0
  ),
  hits as (
    select h.id, h.name, h.star_rating, b.nightly_price, b.offer
    from public.hotels h
    left join best b on b.hotel_id = h.id
    left join flags f on f.hotel_id = h.id
    where h.is_published
      -- priced hotels need a free room for these dates; info-only hotels (no room types) are always listed
      and (b.hotel_id is not null or not exists (select 1 from public.room_types rt where rt.hotel_id = h.id))
      and (not exists (select 1 from terms) or exists (select 1 from terms where h.search_text like terms.pattern))
      and case coalesce(p_filter, 'all')
            when 'pool'        then public.hotel_has_amenity(h.id, array['pool'])
            when 'beach'       then public.hotel_has_amenity(h.id, array['beach', 'sea_view'])
            when 'breakfast'   then coalesce(f.breakfast, false) or public.hotel_has_amenity(h.id, array['breakfast'])
            when 'free-cancel' then coalesce(f.refundable, false)
            when 'stars'       then coalesce(h.star_rating, 0) >= 4
            else true
          end
  )
  select id, offer, count(*) over ()
  from hits
  order by
    case when p_sort = 'stars' then -coalesce(star_rating, 0) else 0 end,
    (nightly_price is null),
    case when p_sort = 'price-desc' then -nightly_price else nightly_price end,
    name, id
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

grant execute on function public.hotel_has_amenity(uuid, text[]) to anon, authenticated;
grant execute on function public.search_hotels(date, date, integer, integer, integer, text[], text, text, integer, integer) to anon, authenticated;
