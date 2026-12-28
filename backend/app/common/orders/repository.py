"""Order database access: checkout reads, orders, order items and status history."""

from typing import Any

from postgrest import CountMethod

from app.common.pagination import page_range
from app.common.rows import as_rows, first_row
from app.database.supabase_client import get_service_role_client, get_user_scoped_client

# buyer/seller read profiles_public (20260923080100_profiles_public_view.sql), not profiles
# directly — profiles' own RLS only lets a caller see their own row, so a buyer could never see
# the seller's name on their own order (and vice versa) otherwise.
# `deadline_at` and `dispute_until` are computed fields (20261228090000): the dates the database itself enforces.
ORDER_SELECT = (
    "*, deadline_at, dispute_until, order_items(*, listing:listings(title,unit)), "
    "buyer:profiles_public!orders_buyer_id_fkey(id,full_name), "
    "seller:profiles_public!orders_seller_id_fkey(id,full_name), "
    "payments(method,status,created_at), order_return:order_returns(*), refund:order_refunds(*)"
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


async def place_orders(
    access_token: str,
    items: list[dict],
    details: dict[str, Any],
    checkout_key: str | None,
    expected_totals: dict | None,
) -> list[dict]:
    """The whole checkout in one database transaction (place_orders, 20261227080000_checkout_integrity.sql), run as the
    buyer so row-level security and the insert guards apply."""
    client = await get_user_scoped_client(access_token)
    response = await client.rpc(
        "place_orders",
        {
            "p_items": items,
            "p_details": details,
            "p_checkout_key": checkout_key,
            "p_expected_totals": expected_totals,
        },
    ).execute()
    return as_rows(response)


# The orders an earlier attempt with this key already placed.
async def fetch_orders_by_checkout_key(access_token: str, buyer_id: str, checkout_key: str) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    response = await (
        client.table("orders")
        .select("*")
        .eq("buyer_id", buyer_id)
        .eq("checkout_key", checkout_key)
        .order("order_number")
        .execute()
    )
    return as_rows(response)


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


# How many of the user's orders are in any of these statuses: a count only, no rows.
async def count_orders(access_token: str, user_id: str, as_: str, statuses: tuple[str, ...]) -> int:
    column = "buyer_id" if as_ == "buyer" else "seller_id"
    client = await get_user_scoped_client(access_token)
    response = await (
        client.table("orders")
        .select("id", count=CountMethod.exact, head=True)
        .eq(column, user_id)
        .in_("status", list(statuses))
        .execute()
    )
    return response.count or 0


# Lists all orders (admin), optionally by status.
async def fetch_all_orders(
    access_token: str, status: str | None = None, stalled_since: str | None = None, stalled: tuple[str, ...] = ()
) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    query = client.table("orders").select(ORDER_SELECT)
    if status:
        query = query.eq("status", status)
    if stalled_since:
        query = query.in_("status", list(stalled)).lt("updated_at", stalled_since)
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


# Sets an order's status, with the participant's reason or the admin's (settling a dispute).
async def update_order_status(
    access_token: str,
    order_id: str,
    status: str,
    admin_action_reason: str | None = None,
    status_reason: str | None = None,
) -> None:
    # A reason goes only with the change it explains: guard_orders_update refuses it otherwise.
    fields = {"status": status}
    if admin_action_reason is not None:
        fields["admin_action_reason"] = admin_action_reason
    if status_reason is not None:
        fields["status_reason"] = status_reason
    client = await get_user_scoped_client(access_token)
    await client.table("orders").update(fields).eq("id", order_id).execute()


# The seller hands the goods over, with or without the cash (mark_delivered, 20261228090000_order_lifecycle.sql).
async def mark_delivered(access_token: str, order_id: str, cash_collected: bool) -> None:
    client = await get_user_scoped_client(access_token)
    await client.rpc("mark_delivered", {"p_order_id": order_id, "p_cash_collected": cash_collected}).execute()


# Records the storage place a dealer sends an order from; the dispatch trigger reads it.
async def set_dispatch_location(access_token: str, order_id: str, location_id: str) -> None:
    client = await get_user_scoped_client(access_token)
    await client.rpc("set_dispatch_location", {"p_order_id": order_id, "p_location_id": location_id}).execute()


# The buyer confirms the goods arrived; a paid order completes (confirm_receipt, same migration).
async def confirm_receipt(access_token: str, order_id: str) -> None:
    client = await get_user_scoped_client(access_token)
    await client.rpc("confirm_receipt", {"p_order_id": order_id}).execute()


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


# A return or refund function (20261228130000_order_returns.sql), run as the caller: each checks who they are.
async def call_order_function(access_token: str, name: str, params: dict[str, Any]) -> None:
    client = await get_user_scoped_client(access_token)
    await client.rpc(name, params).execute()


# The caller's cart, each line with its problem if it has one (cart_lines, 20261228140000_cart.sql).
async def fetch_cart(access_token: str) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    return as_rows(await client.rpc("cart_lines", {}).execute())


async def set_cart_line(access_token: str, user_id: str, listing_id: str, quantity: int, accept_price: bool) -> None:
    row: dict[str, Any] = {"user_id": user_id, "listing_id": listing_id, "quantity": quantity}
    if accept_price:
        row["seen_price"] = 0  # any change makes the database stamp the current price
    client = await get_user_scoped_client(access_token)
    await client.table("cart_items").upsert(row, on_conflict="user_id,listing_id").execute()


async def delete_cart_line(access_token: str, user_id: str, listing_id: str) -> None:
    client = await get_user_scoped_client(access_token)
    await client.table("cart_items").delete().eq("user_id", user_id).eq("listing_id", listing_id).execute()


async def merge_cart(access_token: str, items: list[dict]) -> None:
    client = await get_user_scoped_client(access_token)
    await client.rpc("merge_cart", {"p_items": items}).execute()
