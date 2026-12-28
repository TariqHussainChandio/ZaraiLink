-- Plan O3 (D22): an online order is not the seller's until it is paid. The value is added on its own because a new enum
-- value cannot be used in the transaction that adds it.
alter type public.order_status add value if not exists 'awaiting_payment' before 'pending';
