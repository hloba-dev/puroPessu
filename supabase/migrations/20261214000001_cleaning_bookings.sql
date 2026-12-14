-- Puro: home cleaning bookings, more statuses for the callback requests, hours added by hand.
set search_path = public, extensions;

-- ---------- statuses of the requests ----------
-- The cleaning requests need to say how the call ended. The type is shared with the other request
-- tables; those keep offering only new / in_progress / done.
alter type public.request_status add value if not exists 'no_answer';
alter type public.request_status add value if not exists 'booked';
alter type public.request_status add value if not exists 'cancelled';
alter type public.request_status add value if not exists 'not_done';

-- ---------- cleaning bookings ----------
-- Made by the owner in the admin panel after the call. They have nothing in common with the
-- upholstery bookings: no online calendar, no price list, no e-mails. A booking is given to a
-- worker account, and that worker sees it in the worker area.
create table public.cleaning_bookings (
  id uuid primary key default gen_random_uuid(),
  -- the callback request the booking came from, if any
  request_id uuid references public.cleaning_requests (id) on delete set null,
  customer_name text not null,
  phone text not null,
  address text not null default '',
  cleaning_type text not null default 'regular' check (cleaning_type in ('regular', 'deep', 'move_out', 'other')),
  area_m2 int check (area_m2 between 1 and 5000),
  starts_at timestamptz not null,
  duration_min int not null default 120 check (duration_min between 15 and 24 * 60),
  -- agreed price, for the owner only
  price_cents int check (price_cents >= 0),
  notes text,
  -- the worker who does the cleaning; null = nobody yet
  assigned_to uuid references public.staff_accounts (user_id) on delete set null,
  status text not null default 'planned' check (status in ('planned', 'done', 'cancelled', 'not_done')),
  created_at timestamptz not null default now()
);
create index cleaning_bookings_starts_idx on public.cleaning_bookings (starts_at);
create index cleaning_bookings_worker_idx on public.cleaning_bookings (assigned_to, starts_at);

alter table public.cleaning_bookings enable row level security;

-- workers never read the table directly: the server does it with the service role after checking the session
create policy "admins manage cleaning_bookings" on public.cleaning_bookings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.cleaning_bookings from anon;
revoke truncate on public.cleaning_bookings from authenticated;

-- ---------- hours added by hand ----------
-- "Add 3 hours" without a from–to: the entry is still a closed shift (so every sum keeps working),
-- marked as manual so that the invented clock times are never shown.
alter table public.work_shifts
  add column if not exists is_manual boolean not null default false,
  add column if not exists note text;
