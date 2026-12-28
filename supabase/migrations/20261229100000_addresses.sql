-- Plan U phase U4: saved delivery addresses (docs/plan-ui.md). A buyer keeps a few places to have goods brought to.
-- Orders keep their own copy of the address they were sent to (20261227080000), so changing or deleting one here never
-- rewrites an order.

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 40),
  address text not null check (char_length(btrim(address)) between 1 and 300),
  city text not null check (char_length(btrim(city)) between 1 and 80),
  phone text not null check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index addresses_user_id_idx on public.addresses (user_id, created_at);
create unique index addresses_one_default_idx on public.addresses (user_id) where is_default;

alter table public.addresses enable row level security;

revoke all on public.addresses from anon, authenticated;
grant select, insert, update, delete on public.addresses to authenticated;

-- An address is its owner's alone: not sellers', not the admin's (a seller sees the address on the order).
create policy "addresses_select_own" on public.addresses for select to authenticated
  using (user_id = (select auth.uid()));
create policy "addresses_insert_own" on public.addresses for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and not (select public.is_suspended())
    and (select public.is_account_approved())
  );
create policy "addresses_update_own" on public.addresses for update to authenticated
  using (user_id = (select auth.uid()) and not (select public.is_suspended()) and (select public.is_account_approved()))
  with check (user_id = (select auth.uid()));
create policy "addresses_delete_own" on public.addresses for delete to authenticated
  using (user_id = (select auth.uid()));

-- At most ten per account, and one default: choosing a new default clears the old one in the same statement. Runs as
-- the caller, whose policies already limit both reads and writes to their own rows.
create function public.guard_addresses()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.addresses where user_id = new.user_id) >= 10 then
    raise exception 'You can keep up to 10 addresses' using errcode = 'check_violation';
  end if;
  if new.is_default then
    update public.addresses set is_default = false
     where user_id = new.user_id and is_default and id <> new.id;
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_addresses() from public, anon, authenticated;

create trigger guard_addresses
  before insert or update on public.addresses
  for each row execute function public.guard_addresses();

-- A deleted account keeps no address (as 20261229080000, with the addresses added).
create or replace function public.forget_deleted_buyer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.orders
     set delivery_address = null, delivery_city = null, contact_phone = null, buyer_note = null
   where buyer_id = new.id
     and status in ('completed', 'cancelled', 'rejected', 'refunded', 'expired', 'payment_failed', 'returned');
  -- A stored checkout reply carries the address too, and nothing else would ever remove a deleted user's rows.
  delete from public.idempotency_keys where user_id = new.id;
  delete from public.cart_items where user_id = new.id;
  delete from public.wishlist_items where user_id = new.id;
  delete from public.addresses where user_id = new.id;
  return new;
end;
$$;
