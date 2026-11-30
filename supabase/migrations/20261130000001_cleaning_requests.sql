-- Puro: callback requests from the home cleaning site (kotisiivous.puropesu.fi).
-- A visitor leaves the details of the home and the address; the owner calls back with a price.
-- Written only by the server (service role) after validation and the rate limit; read by admins.
set search_path = public, extensions;

create table public.cleaning_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  email text,
  cleaning_type text not null check (cleaning_type in ('regular', 'deep', 'move_out', 'other')),
  area_m2 int not null check (area_m2 between 1 and 5000),
  -- '1' … '4', '5+'
  rooms text not null,
  street text not null,
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  city text not null,
  preferred_date date,
  notes text,
  locale text not null default 'fi',
  status public.request_status not null default 'new',
  created_at timestamptz not null default now()
);
create index cleaning_requests_created_idx on public.cleaning_requests (created_at desc);

alter table public.cleaning_requests enable row level security;

create policy "admins manage cleaning_requests" on public.cleaning_requests
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.cleaning_requests from anon;
revoke truncate on public.cleaning_requests from authenticated;
