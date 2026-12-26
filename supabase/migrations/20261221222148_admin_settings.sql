-- Server-only settings (for example the token that protects the tripadvisor-admin Edge Function).
-- RLS is on with no policies, so anon and signed-in users can't read or write it; only the service role can.
-- The token value itself is generated in the database and is never committed.
create table public.admin_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.admin_settings enable row level security;
revoke all on public.admin_settings from anon, authenticated;
comment on table public.admin_settings is 'Server-only settings. No client access (RLS on, no policies).';
