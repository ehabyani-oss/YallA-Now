-- Bookings must go through create_booking, which prices the stay and checks
-- availability on the server. A direct insert policy would let a client choose
-- its own price, status and dates, so it is removed.
drop policy if exists "Users create own booking requests" on public.bookings;

-- A rate plan is a partner deal when it has a partner booking link, whatever its source label says.
create or replace function public.create_booking(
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
  if v_plan.external_booking_url is not null then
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

revoke execute on function public.create_booking(uuid, date, date, integer, integer, integer, text, text, text) from public, anon;
grant  execute on function public.create_booking(uuid, date, date, integer, integer, integer, text, text, text) to authenticated;

-- Rate plans sold by YallA Now itself are 'direct'.
update public.rate_plans set source = 'direct' where external_booking_url is null and source <> 'direct';
