-- Puro: the callback form of the cleaning site became short (name, phone, type of cleaning, floor area).
-- The number of rooms and the address are no longer asked up front: they are agreed on the call.
set search_path = public, extensions;

alter table public.cleaning_requests
  alter column rooms drop not null,
  alter column street drop not null,
  alter column postal_code drop not null,
  alter column city drop not null;
