-- Plan U phase U3: home and discovery (docs/plan-ui.md). Category pictures, admin-managed home banners, the bucket that
-- holds both, and the "popular" row. Banners are reference data an admin curates: nothing here invents an offer.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. Category pictures
-- ---------------------------------------------------------------------------------------------------------------------

-- The public URL of the category's picture in catalog-images; null shows the category's icon. Existing category policies
-- (public read, admin write with a second factor) and its audit trigger cover the column.
alter table public.categories
  add column image_url text check (image_url is null or char_length(image_url) <= 500);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. Home banners
-- ---------------------------------------------------------------------------------------------------------------------

create table public.banners (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  title_ur text check (title_ur is null or char_length(btrim(title_ur)) between 1 and 80),
  image_url text not null check (char_length(image_url) <= 500),
  -- Where a tap goes: this category in the market, or nowhere.
  category_id uuid references public.categories (id) on delete set null,
  is_active boolean not null default true,
  sort_order integer not null default 0 check (sort_order between 0 and 999),
  created_at timestamptz not null default now()
);

create index banners_category_id_idx on public.banners (category_id);
create index banners_active_order_idx on public.banners (sort_order, created_at) where is_active;

alter table public.banners enable row level security;

revoke all on public.banners from anon, authenticated;
grant select on public.banners to anon, authenticated;
grant insert, update, delete on public.banners to authenticated;
grant select on public.banners to service_role;

-- One select policy per role: visitors see the banners that are on, an admin also sees the ones that are off.
create policy "banners_select_anon" on public.banners for select to anon
  using (is_active);
create policy "banners_select_authenticated" on public.banners for select to authenticated
  using (is_active or (select public.is_admin()));
-- Writes need the second factor, like every admin write (BR-15).
create policy "banners_admin_insert" on public.banners for insert to authenticated
  with check ((select public.is_admin_aal2()));
create policy "banners_admin_update" on public.banners for update to authenticated
  using ((select public.is_admin_aal2()))
  with check ((select public.is_admin_aal2()));
create policy "banners_admin_delete" on public.banners for delete to authenticated
  using ((select public.is_admin_aal2()));

create trigger audit_admin_write after insert or update or delete on public.banners
  for each row execute function public.audit_reference_write('reference_data_changed');

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. The catalog-images bucket: public to read, written only by the admin
-- ---------------------------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalog-images', 'catalog-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- A public bucket serves its files by URL without a select policy; this one is for the admin's own delete and replace.
create policy "catalog_images_admin_select" on storage.objects for select to authenticated
  using (bucket_id = 'catalog-images' and (select public.is_admin()));
create policy "catalog_images_admin_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'catalog-images' and (select public.is_admin_aal2()));
create policy "catalog_images_admin_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'catalog-images' and (select public.is_admin_aal2()));

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. Popular listings
-- ---------------------------------------------------------------------------------------------------------------------

-- Who viewed what is private to each listing's owner (listing_views policies), so the ranking is made here and only the
-- order leaves the database: no viewer and no count. A plain count over 30 days, not a recommender (docs/plan-ui.md U3).
create function public.popular_listing_ids(p_limit integer default 10)
returns setof uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select l.id
    from public.listings l
    join public.listing_views v on v.listing_id = l.id and v.created_at > now() - interval '30 days'
   where l.status = 'active'
   group by l.id, l.created_at
   order by count(*) desc, l.created_at desc, l.id
   limit least(greatest(coalesce(p_limit, 10), 1), 30)
$$;

revoke execute on function public.popular_listing_ids(integer) from public;
grant execute on function public.popular_listing_ids(integer) to anon, authenticated, service_role;
