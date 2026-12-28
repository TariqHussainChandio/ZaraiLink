-- Plan O4: new enum values, on their own because a new value cannot be used in the transaction that adds it.
alter type public.order_status add value if not exists 'delivery_failed' after 'dispatched';
alter type public.order_status add value if not exists 'returned' after 'completed';
alter type public.inventory_movement_source add value if not exists 'ZARAILINK_RETURN' after 'ZARAILINK_ORDER';
