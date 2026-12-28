-- The list screens filter on one column and show the newest first. With only the filter column indexed, the database
-- reads every matching row and sorts it to return one page; these indexes hand back the page already in order.
-- Each replaces nothing: the older single-column indexes are left for their foreign keys.
create index if not exists listings_status_newest_idx on public.listings (status, created_at desc, id);
create index if not exists orders_buyer_newest_idx on public.orders (buyer_id, created_at desc);
create index if not exists orders_seller_newest_idx on public.orders (seller_id, created_at desc);
create index if not exists notifications_user_newest_idx on public.notifications (user_id, created_at desc);
