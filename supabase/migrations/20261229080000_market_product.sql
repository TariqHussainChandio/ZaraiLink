-- Plan U2 (D29, docs/plan-ui.md): what a product page and its cards need. Ratings kept on the listing so the market can
-- show and sort by them, a seller's public facts, optional specifications and delivery time, photos on reviews, and a
-- buyer's wishlist on the account instead of on one phone.

-- ── listing facts ────────────────────────────────────────────────────────

-- Specifications are a short list of {"label": "...", "value": "..."} pairs in the seller's own words.
create function public.listing_specifications_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) <= 10
     and not exists (
       select 1 from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]'::jsonb end) as e
        where jsonb_typeof(e) <> 'object'
           or jsonb_typeof(e -> 'label') is distinct from 'string'
           or jsonb_typeof(e -> 'value') is distinct from 'string'
           or char_length(btrim(e ->> 'label')) not between 1 and 40
           or char_length(btrim(e ->> 'value')) not between 1 and 80
     )
$$;
revoke execute on function public.listing_specifications_valid(jsonb) from public, anon;
grant execute on function public.listing_specifications_valid(jsonb) to authenticated, service_role;

alter table public.listings
  add column specifications jsonb not null default '[]'
    constraint listings_specifications_shape check (public.listing_specifications_valid(specifications)),
  -- The seller's own promise, shown as "usually delivered in N days"; null when they give none.
  add column delivery_days smallint constraint listings_delivery_days_range check (delivery_days between 1 and 30),
  -- Both are derived from reviews by refresh_listing_rating(); no client writes them.
  add column rating_avg numeric(3, 2),
  add column rating_count integer not null default 0;

create index listings_price_idx on public.listings (price);
create index listings_rating_idx on public.listings (rating_avg desc nulls last, rating_count desc);

-- A seller must not be able to write their own stars. refresh_listing_rating runs as the table owner, so it passes.
create function public.guard_listing_rating()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.rating_avg := null;
      new.rating_count := 0;
    else
      new.rating_avg := old.rating_avg;
      new.rating_count := old.rating_count;
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_listing_rating() from public, anon, authenticated;
create trigger guard_listing_rating
  before insert or update on public.listings
  for each row execute function public.guard_listing_rating();

-- A hidden review counts in no rating (SRDS §14), so hiding and restoring recompute it too.
create function public.refresh_listing_rating()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_listing uuid;
begin
  foreach v_listing in array array[
    case when tg_op <> 'DELETE' then new.listing_id end,
    case when tg_op <> 'INSERT' then old.listing_id end
  ] loop
    continue when v_listing is null;
    update public.listings l
       set rating_avg = r.average, rating_count = r.total
      from (select round(avg(rating), 2) as average, count(*)::integer as total
              from public.reviews where listing_id = v_listing and hidden_at is null) r
     where l.id = v_listing and (l.rating_avg is distinct from r.average or l.rating_count <> r.total);
  end loop;
  return null;
end;
$$;
revoke execute on function public.refresh_listing_rating() from public, anon, authenticated;
create trigger refresh_listing_rating
  after insert or delete or update of hidden_at, rating, listing_id on public.reviews
  for each row execute function public.refresh_listing_rating();

update public.listings l
   set rating_avg = r.average, rating_count = r.total
  from (select listing_id, round(avg(rating), 2) as average, count(*)::integer as total
          from public.reviews where listing_id is not null and hidden_at is null group by listing_id) r
 where l.id = r.listing_id;

-- The facts a buyer weighs about a seller. Only counts and dates that are already public one row at a time.
create function public.seller_summary(p_seller uuid)
returns table (member_since timestamptz, rating_avg numeric, rating_count integer, active_listings integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.created_at,
         (select round(avg(r.rating), 2) from public.reviews r
           where r.seller_id = p.id and r.consultation_id is null and r.hidden_at is null),
         (select count(*)::integer from public.reviews r
           where r.seller_id = p.id and r.consultation_id is null and r.hidden_at is null),
         (select count(*)::integer from public.listings l where l.owner_id = p.id and l.status = 'active')
    from public.profiles p
   where p.id = p_seller and p.role in ('farmer', 'dealer')
$$;
revoke execute on function public.seller_summary(uuid) from public;
grant execute on function public.seller_summary(uuid) to anon, authenticated;

-- ── photos on reviews ────────────────────────────────────────────────────

alter table public.reviews
  add column photos text[] not null default '{}'
    constraint reviews_photos_count check (cardinality(photos) <= 3);
-- Inserts on reviews are granted column by column (20261023080000): without this every new review is refused.
grant insert (photos) on public.reviews to authenticated;

-- A review may only carry photos from its own author's folder, or it could put someone else's upload on show.
create function public.guard_review_photos()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if exists (select 1 from unnest(new.photos) as photo where photo is null or photo not like new.buyer_id::text || '/%') then
    raise exception 'A review can carry only your own photos' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_review_photos() from public, anon, authenticated;
create trigger guard_review_photos
  before insert or update of photos, buyer_id on public.reviews
  for each row execute function public.guard_review_photos();

-- Private, so hiding a review also takes its photos off show.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Clients read only their own uploads (the admin all of them). Everyone else gets a short-lived link from the API,
-- which signs only the photos of reviews the reader may already see, so hiding a review takes its photos down.
create policy review_photos_read on storage.objects for select to authenticated
  using (
    bucket_id = 'review-photos'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin()))
  );
create policy review_photos_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'review-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and not (select public.is_suspended())
    and (select public.is_account_approved())
  );

-- ── the wishlist, on the account ─────────────────────────────────────────

create table public.wishlist_items (
  -- A key of its own, as cart_items has: a (user_id, listing_id) key would read to PostgREST as a link table.
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  added_at timestamptz not null default now(),
  unique (user_id, listing_id)
);
create index wishlist_items_listing_id_idx on public.wishlist_items (listing_id);

alter table public.wishlist_items enable row level security;
revoke all on public.wishlist_items from anon, authenticated;
grant select, insert, delete on public.wishlist_items to authenticated;

create policy wishlist_items_select_own on public.wishlist_items for select to authenticated
  using (user_id = (select auth.uid()));
-- Only a buyer keeps a wishlist (D20).
create policy wishlist_items_insert_own on public.wishlist_items for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and not (select public.is_suspended())
    and (select public.caller_role()) = 'buyer'
    and exists (select 1 from public.listings l where l.id = wishlist_items.listing_id and l.status = 'active')
  );
create policy wishlist_items_delete_own on public.wishlist_items for delete to authenticated
  using (user_id = (select auth.uid()));

-- A deleted account keeps no wishlist (as 20261228140000, with the wishlist added).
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
  return new;
end;
$$;
