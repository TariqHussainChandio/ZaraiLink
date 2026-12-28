"""Moves an order through its cycle as whoever owns each step, with what the step needs (plan O2).

The seller fulfils and hands over (`delivered`, saying whether the cash came with it); the buyer confirms receipt
(`completed`) or reports a problem. Rejecting, cancelling and disputing carry a reason the other side reads.
"""

from __future__ import annotations

# Pending to finished, in order.
WALK = ("confirmed", "processing", "ready", "dispatched", "delivered", "completed")
BUYER_MOVES = frozenset({"completed", "disputed"})
REASONED = frozenset({"rejected", "cancelled", "disputed"})
REASON = "Smoke test reason"


def move_body(to: str) -> dict:
    body: dict = {"to": to}
    if to in REASONED:
        body["reason"] = REASON
    if to == "delivered":
        body["cash_collected"] = True
    return body


def step(api_client, order_id: str, to: str, seller_token: str, buyer_token: str, headers: dict | None = None):
    token = buyer_token if to in BUYER_MOVES else seller_token
    return api_client("PATCH", f"/api/v1/orders/{order_id}/status", token, json=move_body(to), headers=headers or {})


def walk(api_client, order_id: str, seller_token: str, buyer_token: str, to: str = "completed") -> None:
    """Takes a pending order to `to`; `disputed` goes on from `completed`."""
    path = (*WALK, "disputed")
    for target in path[: path.index(to) + 1]:
        moved = step(api_client, order_id, target, seller_token, buyer_token)
        assert moved.status_code == 204, f"{target}: {moved.text}"
