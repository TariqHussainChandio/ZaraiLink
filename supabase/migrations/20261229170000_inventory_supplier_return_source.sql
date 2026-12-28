-- D30 W5: goods sent back to a supplier are their own movement source. An enum value cannot be used in the transaction
-- that adds it, so it has a migration of its own, ahead of the one that uses it.
alter type public.inventory_movement_source add value if not exists 'SUPPLIER_RETURN';
