-- U5 (docs/plan-ui.md): an order line keeps a picture of what was bought, as it keeps the title and unit, so order lists
-- still show it after the listing changes or goes. Existing rows take the listing's current first photo.

alter table public.order_items add column image_url text;

update public.order_items oi
set image_url = l.images[1]
from public.listings l
where l.id = oi.listing_id;

-- Copied from the listing, so a client cannot name its own line or its picture.
create or replace function public.snapshot_order_item()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select l.title, l.unit, l.images[1] into new.title, new.unit, new.image_url
  from public.listings l
  where l.id = new.listing_id;
  return new;
end;
$$;

revoke execute on function public.snapshot_order_item() from public, anon, authenticated;
