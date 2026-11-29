-- Puro: worker accounts and time tracking
-- A worker signs in at /staff with a login and a password created by the owner in the admin panel.
-- The login is a Supabase Auth user; what the account may do is decided by its row in `staff_accounts`.
-- Workers never touch these tables directly: the server reads and writes them with the service role
-- after checking the session, so RLS only needs to let admins in.
set search_path = public, extensions;

create table public.staff_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  login text not null unique check (login ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  name text not null,
  -- the cleaner whose bookings this account sees; null = no bookings at all
  staff_id int references public.staff (id) on delete set null,
  can_view_bookings boolean not null default false,
  can_create_bookings boolean not null default false,
  can_set_status boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.work_shifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.staff_accounts (user_id) on delete cascade,
  started_at timestamptz not null default now(),
  -- null = the shift is still running
  ended_at timestamptz,
  -- set when the owner pays the hours out: the shift leaves the "to pay" total but stays in the history
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at >= started_at),
  check (paid_at is null or ended_at is not null)
);
-- a worker cannot be clocked in twice
create unique index work_shifts_one_open_idx on public.work_shifts (user_id) where ended_at is null;
create index work_shifts_user_idx on public.work_shifts (user_id, started_at desc);

alter table public.staff_accounts enable row level security;
alter table public.work_shifts enable row level security;

create policy "admins manage staff_accounts" on public.staff_accounts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admins manage work_shifts" on public.work_shifts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.staff_accounts, public.work_shifts from anon;
revoke truncate on public.staff_accounts, public.work_shifts from authenticated;
