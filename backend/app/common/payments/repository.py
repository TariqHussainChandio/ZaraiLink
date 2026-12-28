"""Payment database access: payments, their transactions and the order they pay."""

from typing import cast

from app.common.pagination import page_range
from app.common.rows import as_rows, first_row
from app.database.supabase_client import get_service_role_client, get_user_scoped_client


# Reads the order fields needed to start a payment, or None.
async def get_order_for_payment(access_token: str, order_id: str) -> dict | None:
    client = await get_user_scoped_client(access_token)
    response = (
        await client.table("orders").select("id,buyer_id,seller_id,status,total").eq("id", order_id).limit(1).execute()
    )
    rows = as_rows(response)
    return rows[0] if rows else None


# Inserts a payment row for an order.
async def insert_payment(access_token: str, order_id: str, buyer_id: str, amount: float, method: str) -> dict:
    # N1 fix: insert() has no .select() on the pinned postgrest-py client — the write's own
    # returning=representation default already includes the full row.
    client = await get_user_scoped_client(access_token)
    response = (
        await client.table("payments")
        .insert(
            {
                "order_id": order_id,
                "buyer_id": buyer_id,
                "amount": amount,
                "method": method,
                "provider": "manual" if method == "cod" else "sandbox",
                "status": "pending",
            }
        )
        .execute()
    )
    return first_row(response)


# Reads one payment, or None.
async def fetch_payment_by_id(access_token: str, payment_id: str) -> dict | None:
    client = await get_user_scoped_client(access_token)
    response = await client.table("payments").select("*").eq("id", payment_id).limit(1).execute()
    rows = as_rows(response)
    return rows[0] if rows else None


# Reads the latest payment of an order, or None.
async def fetch_payment_by_order_id(access_token: str, order_id: str) -> dict | None:
    client = await get_user_scoped_client(access_token)
    response = await (
        client.table("payments").select("*").eq("order_id", order_id).order("created_at", desc=True).limit(1).execute()
    )
    rows = as_rows(response)
    return rows[0] if rows else None


# Lists the transaction events of a payment.
async def fetch_payment_transactions(access_token: str, payment_id: str) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    response = await (
        client.table("payment_transactions")
        .select("*")
        .eq("payment_id", payment_id)
        .order("created_at", desc=True)
        .range(*page_range())
        .execute()
    )
    return as_rows(response)


# Sets a payment's status.
async def update_payment_status(access_token: str, payment_id: str, status: str) -> dict:
    client = await get_user_scoped_client(access_token)
    response = await client.table("payments").update({"status": status}).eq("id", payment_id).execute()
    return first_row(response)


# The latest events of a payment, newest first (the gateway reads its own scenario and pending marker from these).
async def fetch_recent_events(access_token: str, payment_id: str) -> list[dict]:
    client = await get_user_scoped_client(access_token)
    response = await (
        client.table("payment_transactions")
        .select("event_type,payload,created_at")
        .eq("payment_id", payment_id)
        .order("created_at", desc=True)
        .limit(10)
        .execute()
    )
    return as_rows(response)


async def start_sandbox_payment(payment_id: str, buyer_id: str, channel: str, last4: str, scenario: str) -> None:
    """Moves a gateway payment to processing and records the first step. Service role: the function is not granted to
    `authenticated` (20261225080000_sandbox_payments.sql), so only this backend can call it, and the service has already
    checked that `buyer_id` is the signed-in buyer of this payment."""
    await (
        get_service_role_client()
        .rpc(
            "start_sandbox_payment",
            {
                "p_payment_id": payment_id,
                "p_buyer_id": buyer_id,
                "p_channel": channel,
                "p_last4": last4,
                "p_scenario": scenario,
            },
        )
        .execute()
    )


async def settle_sandbox_payment(
    payment_id: str, buyer_id: str, outcome: str, reference: str | None, reason: str | None
) -> None:
    """Records the gateway's answer: successful, failed or still processing. Service role, as above."""
    await (
        get_service_role_client()
        .rpc(
            "settle_sandbox_payment",
            {
                "p_payment_id": payment_id,
                "p_buyer_id": buyer_id,
                "p_outcome": outcome,
                "p_reference": reference,
                "p_reason": reason,
            },
        )
        .execute()
    )


async def change_payment_method(access_token: str, order_id: str, method: str) -> dict:
    """Closes the open payment and opens one with the new method, as one change (change_payment_method)."""
    client = await get_user_scoped_client(access_token)
    response = await client.rpc("change_payment_method", {"p_order_id": order_id, "p_method": method}).execute()
    # A function returning one row answers with the object itself.
    return cast(dict, response.data)


async def record_sandbox_wrong_code(payment_id: str, buyer_id: str) -> int:
    """Counts a wrong code and returns the tries left; the database fails the payment at the fifth. Service role."""
    response = await (
        get_service_role_client()
        .rpc("record_sandbox_wrong_code", {"p_payment_id": payment_id, "p_buyer_id": buyer_id})
        .execute()
    )
    return int(cast(int, response.data))
