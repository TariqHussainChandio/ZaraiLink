"""Order database access: checkout reads, orders, order items and status history."""

from typing import Any

from app.common.pagination import page_range
from app.common.rows import as_rows, first_row
from app.database.supabase_client import get_service_role_client, get_user_scoped_client

# buyer/seller read profiles_public (20260923080100_profiles_public_view.sql), not profiles
# directly — profiles' own RLS only lets a caller see their own row, so a buyer could never see
# the seller's name on their own order (and vice versa) otherwise.
ORDER_SELECT = (
    "*, order_items(*, listing:listings(title,unit)), "
    "buyer:profiles_public!orders_buyer_id_fkey(id,full_name), "
    "seller:profiles_public!orders_seller_id_fkey(id,full_name), "
    "payments(method,status,created_at)"
)


# Reads the cart's listings with today's price and seller.
async def fetch_listings_for_checkout(access_token: str, listing_ids: list[str]) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    response = (
        await client.table("listings")
        .select("id,status,quantity,price,owner_id,title,inventory_product_id")
        .in_("id", listing_ids)
        .execute()
    )
    return as_rows(response)


async def get_available_stock(listing_ids: list[str]) -> list[dict]:
    """The exact figures behind a checkout (available_stock, 20261022090000_inventory_sync.sql), read server side.

    Service role, because the figures are the dealer's private IMS stock (SRDS §15): the function is not granted to
    `authenticated`, so no buyer or competing dealer can ask PostgREST for them. The ids come only from the caller's own
    cart, after the caller's own listing read (RLS) has returned them, and the figures never leave the server: checkout
    answers with a word, not a number."""
    response = await get_service_role_client().rpc("available_stock", {"listing_ids": listing_ids}).execute()
    return as_rows(response)


# Inserts one order; the delivery charge is its own column (BR-09).
async def insert_order(
    access_token: str, buyer_id: str, seller_id: str, subtotal: float, delivery_charge: float
) -> dict:
    # N1 fix: insert() has no .select() on the pinned postgrest-py client — the write's own
    # returning=representation default already includes the full row.
    client = await get_user_scoped_client(access_token)
    response = (
        await client.table("orders")
        .insert(
            {
                "buyer_id": buyer_id,
                "seller_id": seller_id,
                "status": "pending",
                "product_subtotal": subtotal,
                "delivery_charge": delivery_charge,
            }
        )
        .execute()
    )
    return first_row(response)


# Inserts the items of an order.
async def insert_order_items(access_token: str, order_id: str, items: list[dict[str, Any]]) -> None:
    client = await get_user_scoped_client(access_token)
    await client.table("order_items").insert([{"order_id": order_id, **item} for item in items]).execute()


# Lists the user's orders as buyer or as seller.
async def fetch_orders_for_user(access_token: str, user_id: str, as_: str) -> list[dict]:
    column = "buyer_id" if as_ == "buyer" else "seller_id"
    client = await get_user_scoped_client(access_token)
    response = await (
        client.table("orders")
        .select(ORDER_SELECT)
        .eq(column, user_id)
        .order("created_at", desc=True)
        .range(*page_range())
        .execute()
    )
    return as_rows(response)


# Lists all orders (admin), optionally by status.
async def fetch_all_orders(access_token: str, status: str | None = None) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    query = client.table("orders").select(ORDER_SELECT)
    if status:
        query = query.eq("status", status)
    response = await query.order("created_at", desc=True).range(*page_range()).execute()
    return as_rows(response)


# Reads one order with its items, or None.
async def fetch_order_by_id(access_token: str, order_id: str) -> dict | None:
    client = await get_user_scoped_client(access_token)
    response = await client.table("orders").select(ORDER_SELECT).eq("id", order_id).limit(1).execute()
    rows = as_rows(response)
    return rows[0] if rows else None


# Reads the status history of an order.
async def fetch_order_status_history(access_token: str, order_id: str) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    response = await (
        client.table("order_status_history")
        .select("*")
        .eq("order_id", order_id)
        .order("created_at", desc=True)
        .range(*page_range())
        .execute()
    )
    return as_rows(response)


# Sets an order's status (with an admin reason when settling a dispute).
async def update_order_status(
    access_token: str, order_id: str, status: str, admin_action_reason: str | None = None
) -> None:
    # admin_action_reason goes only with an admin's dispute resolution: guard_orders_update refuses it from anyone else
    # and without a status change, so it always explains the move it was written with.
    fields = {"status": status}
    if admin_action_reason is not None:
        fields["admin_action_reason"] = admin_action_reason
    client = await get_user_scoped_client(access_token)
    await client.table("orders").update(fields).eq("id", order_id).execute()


# Cancels an order as an admin, with a reason.
async def cancel_order_as_admin(access_token: str, order_id: str, reason: str) -> dict:
    # The admin's own token, never the service role: orders_update_participants lets an admin reach an order only before
    # dispatch (or in dispute), and guard_orders_update allows the move to cancelled only with this reason.
    client = await get_user_scoped_client(access_token)
    response = (
        await client.table("orders")
        .update({"status": "cancelled", "admin_action_reason": reason})
        .eq("id", order_id)
        .execute()
    )
    return first_row(response)


# Finds the user's pending orders older than the cutoff.
async def fetch_stale_pending_order_ids(access_token: str, user_id: str, cutoff_iso: str) -> list[str]:
    client = await get_user_scoped_client(access_token)
    response = await (
        client.table("orders")
        .select("id")
        .eq("status", "pending")
        .lt("created_at", cutoff_iso)
        .or_(f"buyer_id.eq.{user_id},seller_id.eq.{user_id}")
        .execute()
    )
    return [row["id"] for row in as_rows(response)]
