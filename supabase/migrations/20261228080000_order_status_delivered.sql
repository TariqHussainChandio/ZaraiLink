-- D24: the goods can be with the buyer before the order is finished (cash still to record, or waiting out the few days
-- in which the buyer may say something is wrong). A new enum value cannot be used in the transaction that adds it, so
-- it has its own file.
alter type public.order_status add value if not exists 'delivered' after 'dispatched';
