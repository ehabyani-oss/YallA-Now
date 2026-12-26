-- Marks the fictional sample hotels used for testing, so the app can label them (for example, an approximate map area).
alter table public.hotels add column is_sample boolean not null default false;
comment on column public.hotels.is_sample is 'True for fictional test hotels. Their location is an approximate area, not a real property.';
update public.hotels set is_sample = true where slug in (
  'palm-crescent-resort', 'marina-loft-hotel', 'nile-garden-hotel', 'citadel-view-inn', 'rainbow-street-boutique',
  'bosphorus-terrace-hotel', 'medina-courtyard-riad', 'nile-breeze-cairo', 'tide-house-el-gouna', 'dar-fayrouz-dahab'
);
