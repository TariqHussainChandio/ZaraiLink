"""D30 W4 and W5 on the real stack: goods sent between warehouses, stock counts, the warehouse an order ships from,
lots with an expiry date, part receipts and supplier returns, each with a second approved dealer who reaches none of
it (BR-03/04).

A fresh dealer per test. Expiry is the one thing the API cannot set up: a delivery with a passed date is refused, so
the lot is received dated today and then dated back as the database owner.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from checkout_bodies import COLLECT
from inventory_world import INV, Dealer, approved_dealer, ok, sql

ORDERS = "/api/v1/orders"


def _today() -> str:
    """The inventory's day is Pakistan's (public.inventory_today)."""
    return (datetime.now(UTC) + timedelta(hours=5)).date().isoformat()


def _setup(api_client, dealer: Dealer) -> dict[str, str]:
    """A shop (the default), a godown and one product."""
    run = uuid.uuid4().hex[:6]

    def post(path: str, body: dict) -> str:
        return ok(api_client("POST", f"{INV}{path}", dealer.token, json=body), 201)["id"]

    return {
        "shop": post("/locations", {"name": f"Shop {run}", "kind": "shop"}),
        "godown": post("/locations", {"name": f"Godown {run}", "kind": "godown"}),
        "product": post("/products", {"sku": f"W45-{run}", "name": f"Urea {run}", "unit": "bag"}),
    }


def _stock_in(api_client, dealer: Dealer, ids: dict, place: str, quantity: float) -> None:
    body = {"product_id": ids["product"], "location_id": ids[place], "quantity": quantity, "reason": "Opening"}
    ok(api_client("POST", f"{INV}/movements/stock-in", dealer.token, json=body), 201)


def _held(api_client, dealer: Dealer, ids: dict) -> dict[str, float]:
    rows = ok(api_client("GET", f"{INV}/stock?product_id={ids['product']}", dealer.token))
    names = {ids["shop"]: "shop", ids["godown"]: "godown"}
    return {names[r["location_id"]]: r["quantity"] for r in rows}


def test_goods_sent_between_warehouses_are_received_short_or_called_back(world, backend_url, api_client):
    a, b = (approved_dealer(backend_url, world.admin.token) for _ in range(2))
    ids = _setup(api_client, a)
    _stock_in(api_client, a, ids, "shop", 20)
    body = {
        "from_location_id": ids["shop"],
        "to_location_id": ids["godown"],
        "lines": [{"product_id": ids["product"], "quantity": 8}],
    }
    sent = ok(api_client("POST", f"{INV}/transfers", a.token, json=body), 201)
    url = f"{INV}/transfers/{sent['id']}"
    assert ok(api_client("GET", url, a.token))["status"] == "sent"
    assert _held(api_client, a, ids) == {"shop": 12}

    short = {"lines": [{"product_id": ids["product"], "quantity": 7}], "shortage_reason": "One torn"}
    assert api_client("GET", url, b.token).status_code == 404
    assert api_client("POST", f"{url}/receive", b.token, json=short).status_code == 404
    assert api_client("POST", f"{url}/cancel", b.token).status_code == 404

    received = ok(api_client("POST", f"{url}/receive", a.token, json=short))
    assert (received["status"], received["shortage_reason"]) == ("received", "One torn")
    assert _held(api_client, a, ids) == {"shop": 12, "godown": 7}

    again = ok(api_client("POST", f"{INV}/transfers", a.token, json=body), 201)
    called_back = ok(api_client("POST", f"{INV}/transfers/{again['id']}/cancel", a.token))
    assert called_back["status"] == "cancelled"
    assert _held(api_client, a, ids) == {"shop": 12, "godown": 7}


def test_a_count_corrects_the_records_and_a_cancelled_one_changes_nothing(world, backend_url, api_client):
    a, b = (approved_dealer(backend_url, world.admin.token) for _ in range(2))
    ids = _setup(api_client, a)
    _stock_in(api_client, a, ids, "godown", 10)

    def start() -> str:
        return ok(api_client("POST", f"{INV}/counts", a.token, json={"location_id": ids["godown"]}), 201)["id"]

    def url(count_id: str) -> str:
        return f"{INV}/counts/{count_id}"

    dropped = start()
    assert ok(api_client("GET", url(dropped), a.token))["status"] == "open"
    assert api_client("GET", url(dropped), b.token).status_code == 404
    assert api_client("POST", f"{url(dropped)}/cancel", b.token).status_code == 404
    assert api_client("POST", f"{url(dropped)}/cancel", a.token).status_code == 204
    assert ok(api_client("GET", url(dropped), a.token))["status"] == "cancelled"

    count = start()
    line = f"{url(count)}/lines/{ids['product']}"
    assert api_client("PUT", line, b.token, json={"counted": 1}).status_code == 404
    saved = ok(api_client("PUT", line, a.token, json={"counted": 9}))
    assert [(r["counted"], r["expected"]) for r in saved["lines"] if r["product_id"] == ids["product"]] == [(9, 10)]
    assert api_client("POST", f"{url(count)}/post", b.token).status_code == 404
    assert ok(api_client("POST", f"{url(count)}/post", a.token)) == {"corrected": 1}
    assert _held(api_client, a, ids) == {"godown": 9}


def test_an_order_ships_from_the_warehouse_the_dealer_chooses(world, backend_url, api_client):
    a, b = (approved_dealer(backend_url, world.admin.token) for _ in range(2))
    ids = _setup(api_client, a)
    _stock_in(api_client, a, ids, "shop", 1)
    _stock_in(api_client, a, ids, "godown", 30)
    listing = ok(
        api_client(
            "POST",
            "/api/v1/marketplace/listings",
            a.token,
            json={
                "title": f"Godown urea {uuid.uuid4().hex[:6]}",
                "price": 100.0,
                "unit": "bag",
                "quantity": 100,
                "category_id": world.category_id,
                "brand": "Smoke",
                "condition": "new",
                "inventory_product_id": ids["product"],
            },
        )
    )
    cart = [{"listing_id": listing["id"], "quantity": 4}]
    [order] = ok(api_client("POST", f"{ORDERS}/checkout", world.buyer.token, json={**COLLECT, "cart_items": cart}))
    status = f"{ORDERS}/{order['id']}/status"
    for step in ("confirmed", "processing", "ready"):
        assert api_client("PATCH", status, a.token, json={"to": step}).status_code == 204

    [held] = ok(api_client("GET", f"{INV}/reservations", a.token))
    assert (held["order_id"], held["quantity"]) == (order["id"], 4)
    sources = ok(api_client("GET", f"{INV}/orders/{order['id']}/sources", a.token))
    available = {s["location_id"]: s["lines"][0]["available"] for s in sources}
    assert available[ids["godown"]] == 30
    for other in (b.token, world.buyer.token):
        refused = api_client("GET", f"{INV}/orders/{order['id']}/sources", other)
        assert refused.status_code in (403, 404), refused.text

    sent = {"to": "dispatched", "location_id": ids["godown"]}
    assert api_client("PATCH", status, a.token, json=sent).status_code == 204
    assert _held(api_client, a, ids) == {"shop": 1, "godown": 26}
    assert ok(api_client("GET", f"{INV}/reservations", a.token)) == []


def test_an_expired_lot_cannot_be_sold_and_goods_go_back_to_the_supplier(world, backend_url, api_client):
    a, b = (approved_dealer(backend_url, world.admin.token) for _ in range(2))
    ids = _setup(api_client, a)
    place = {"product_id": ids["product"], "location_id": ids["godown"]}
    purchase = ok(
        api_client("POST", f"{INV}/purchases", a.token, json={"items": [{**place, "quantity": 100}]}),
        201,
    )
    url = f"{INV}/purchases/{purchase['id']}"
    line = {"item_id": purchase["items"][0]["id"], "quantity": 40, "lot_number": "A12", "expiry_date": _today()}
    part = ok(api_client("POST", f"{url}/receive", a.token, json={"lines": [line]}))
    assert (part["status"], part["items"][0]["quantity_received"]) == ("part_received", 40)

    [lot] = ok(api_client("GET", f"{INV}/batches", a.token))
    assert (lot["lot_number"], lot["quantity"], lot["days_left"]) == ("A12", 40, 0)
    assert ok(api_client("GET", f"{INV}/batches", b.token)) == []
    remove = f"{INV}/batches/{lot['batch_id']}/remove"
    where = {"location_id": ids["godown"]}
    early = api_client("POST", remove, a.token, json=where)
    assert early.status_code >= 400, early.text  # not expired yet

    batch = lot["batch_id"]
    sql(f"update public.inventory_batches set expiry_date = public.inventory_today() - 1 where id = '{batch}'")
    sale = {**place, "source": "LOCAL_SALE", "quantity": 1}
    refused = api_client("POST", f"{INV}/movements/stock-out", a.token, json=sale)
    assert refused.status_code >= 400, refused.text
    assert api_client("POST", remove, b.token, json=where).status_code == 404
    ok(api_client("POST", remove, a.token, json=where), 201)
    assert _held(api_client, a, ids) == {"godown": 0}

    ok(api_client("POST", f"{url}/receive", a.token, json={"lines": [{**line, "lot_number": "B1"}]}))
    back = {**place, "quantity": 2, "reason": "Torn"}
    assert api_client("POST", f"{url}/returns", b.token, json=back).status_code == 404
    assert api_client("POST", f"{url}/close", b.token).status_code == 404
    returned = ok(api_client("POST", f"{url}/returns", a.token, json=back), 201)
    assert [r["quantity"] for r in returned["returned"]] == [2]
    assert ok(api_client("POST", f"{url}/close", a.token))["status"] == "received"
    assert _held(api_client, a, ids) == {"godown": 38}


def test_a_mistake_is_undone_and_a_warehouse_keeps_its_own_minimum(world, backend_url, api_client):
    a, b = (approved_dealer(backend_url, world.admin.token) for _ in range(2))
    ids = _setup(api_client, a)
    body = {"product_id": ids["product"], "location_id": ids["shop"], "quantity": 5, "reason": "Opening"}
    wrong = ok(api_client("POST", f"{INV}/movements/stock-in", a.token, json=body), 201)

    undo = f"{INV}/movements/{wrong['id']}/undo"
    assert api_client("POST", undo, b.token).status_code == 404
    reversal = ok(api_client("POST", undo, a.token), 201)
    assert (reversal["direction"], reversal["quantity"]) == ("out", 5)
    assert _held(api_client, a, ids) == {"shop": 0}

    minimum = f"{INV}/products/{ids['product']}/minimums/{ids['godown']}"
    refused = api_client("PUT", minimum, b.token, json={"min_quantity": 3})
    assert refused.status_code == 404, refused.text
    ok(api_client("PUT", minimum, a.token, json={"min_quantity": 3}))
    alerts = ok(api_client("GET", f"{INV}/alerts", a.token))
    assert ids["godown"] in {row["location_id"] for row in alerts}
