-- Credit for photos that come from elsewhere (Wikimedia Commons): free licenses require the author, license and a link.
alter table public.hotel_images
  add column if not exists author      text check (char_length(author) <= 200),
  add column if not exists license     text check (char_length(license) <= 60),
  add column if not exists license_url text check (license_url ~ '^https?://'),
  add column if not exists source_url  text check (source_url ~ '^https://'),
  add column if not exists source      text check (source in ('wikimedia_commons'));

comment on column public.hotel_images.source is 'Where a photo comes from when it is not our own (wikimedia_commons). Such photos must show their credit.';

create unique index if not exists hotel_images_one_source_per_hotel on public.hotel_images (hotel_id, source) where source is not null;
