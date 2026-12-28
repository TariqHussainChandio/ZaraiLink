"""alerts.py and dashboard.py: the low and out-of-stock rule (default location against the threshold, D8), the
settings defaults, and the dashboard figures computed from the products and the ledger."""

from datetime import datetime, timedelta
from unittest.mock import patch

import pytest

from app.auth.dependencies import AuthenticatedUser
from app.inventory import alerts, dashboard, days

DEALER = AuthenticatedUser(id="dealer-1", email="d@x.com", role="dealer", access_token="tok")
REPO = "app.inventory.repository"
SHOP = {"id": "shop", "name": "Shop", "is_default": True, "is_active": True}
GODOWN = {"id": "godown", "name": "Godown", "is_default": False, "is_active": True}


def _view(pid: str, quantity: float, threshold: float, name: str = "P", cost: float | None = None) -> dict:
    return {
        "id": pid,
        "sku": pid,
        "name": name,
        "unit": "bag",
        "reorder_threshold": threshold,
        "default_location_quantity": quantity,
        "total_quantity": quantity,
        "cost_price": cost,
        "stock": [{"location_id": "shop", "quantity": quantity}],
    }


def _levels(**held: float) -> list[dict]:
    return [{"location_id": place, "quantity": quantity} for place, quantity in held.items()]


@pytest.mark.parametrize(
    ("quantity", "threshold", "status"),
    [(0, 0, "out_of_stock"), (0, 5, "out_of_stock"), (5, 5, "low_stock"), (0.01, 5, "low_stock"), (5.01, 5, None)],
)
def test_the_alert_rule(quantity, threshold, status):
    alert = alerts.stock_alert(_view("p", quantity, threshold), SHOP, [SHOP])
    assert (alert["status"] if alert else None) == status
    if alert:
        assert alert["location_id"] == "shop"


def test_out_of_stock_comes_first_then_the_lowest_quantity():
    views = [_view("a", 3, 5, "A"), _view("b", 0, 1, "B"), _view("c", 1, 5, "C"), _view("d", 9, 5, "D")]
    assert [a["product_id"] for a in alerts.alerts_for(views, [SHOP])] == ["b", "c", "a"]


def test_a_low_place_says_where_more_can_come_from():
    view = {
        **_view("u", 0, 5),
        "stock": [{"location_id": "shop", "quantity": 0}, {"location_id": "godown", "quantity": 40}],
    }
    (alert,) = alerts.alerts_for([view], [SHOP, GODOWN])
    assert (alert["location_name"], alert["status"]) == ("Shop", "out_of_stock")
    assert (alert["from_location_id"], alert["from_location_name"], alert["from_quantity"]) == ("godown", "Godown", 40)


def test_a_place_that_never_held_the_goods_is_not_alerted_but_an_emptied_one_is():
    never = _view("n", 9, 5)
    emptied = {
        **_view("e", 9, 5),
        "stock": [{"location_id": "shop", "quantity": 9}, {"location_id": "godown", "quantity": 0}],
    }
    found = alerts.alerts_for([never, emptied], [SHOP, GODOWN])
    assert [(a["product_id"], a["location_id"]) for a in found] == [("e", "godown")]
    assert alerts.alerts_for([emptied], [SHOP, GODOWN], "shop") == []
    # a closed place is not weighed
    assert alerts.alerts_for([emptied], [SHOP, {**GODOWN, "is_active": False}]) == []


def test_a_places_own_minimum_replaces_the_products_level_there():
    view = {**_view("u", 40, 5), "minimums": [{"location_id": "godown", "min_quantity": 50}]}
    # The godown never held it, but a minimum of its own says it should; 40 in the shop is above the product's 5.
    found = alerts.alerts_for([view], [SHOP, GODOWN])
    assert [(a["location_id"], a["reorder_threshold"], a["quantity"]) for a in found] == [("godown", 50, 0)]
    assert found[0]["from_location_id"] == "shop"
    lower = {**_view("u", 4, 5), "minimums": [{"location_id": "shop", "min_quantity": 2}]}
    assert alerts.alerts_for([lower], [SHOP]) == []


@pytest.mark.asyncio
async def test_alerts_weigh_every_active_product_not_a_page():
    with (
        patch(f"{REPO}.fetch_products", return_value=[]) as fetch,
        patch(f"{REPO}.fetch_all_locations", return_value=[]),
    ):
        await alerts.list_alerts(DEALER, "low_stock")
    assert fetch.call_args.kwargs == {"include_inactive": False, "paged": False}


@pytest.mark.asyncio
async def test_settings_never_saved_read_as_the_defaults_without_a_write():
    with patch(f"{REPO}.fetch_alert_settings", return_value=None), patch(f"{REPO}.upsert_alert_settings") as save:
        settings = await alerts.get_settings(DEALER)
    assert settings == {
        "dealer_id": DEALER.id,
        "default_reorder_threshold": 0,
        "notify_low_stock": True,
        "notify_sync_failure": True,
        "updated_at": None,
    }
    save.assert_not_called()


def _at(days_ago: int, hour: int = 12) -> str:
    day = days.today() - timedelta(days=days_ago)
    return datetime(day.year, day.month, day.day, hour, tzinfo=days.PAKISTAN).isoformat()


def test_the_trend_has_every_day_and_ignores_older_movements():
    rows = [
        {"direction": "in", "quantity": "10", "created_at": _at(0)},
        {"direction": "out", "quantity": 2.5, "created_at": _at(0, 1)},
        {"direction": "out", "quantity": 1, "created_at": _at(29)},
        {"direction": "in", "quantity": 99, "created_at": _at(30)},
    ]
    trend = dashboard.daily_trend(rows)
    assert len(trend) == 30
    assert trend[-1] == {"date": days.today().isoformat(), "in": 10.0, "out": 2.5}
    assert trend[0]["out"] == 1
    assert trend[0]["in"] == 0
    assert sum(p["in"] for p in trend) == 10


@pytest.mark.asyncio
async def test_the_trend_reads_every_page_of_the_window_and_leaves_transfers_out():
    rows = [
        {"direction": "in", "quantity": 1, "created_at": _at(0), "source": "RESTOCK"},
        {"direction": "out", "quantity": 1, "created_at": _at(0), "source": "TRANSFER"},
        {"direction": "in", "quantity": 1, "created_at": _at(0), "source": "TRANSFER"},
    ]
    with patch(f"{REPO}.fetch_all_movements", return_value=rows) as fetch:
        result = await dashboard.trend_movements(DEALER)
    today = days.today()
    assert fetch.call_args.kwargs["since"] == f"{today - timedelta(days=29)}T00:00:00+05:00"
    assert fetch.call_args.kwargs["before"] == f"{today + timedelta(days=1)}T00:00:00+05:00"
    assert [r["source"] for r in result] == ["RESTOCK"]


def _stocked(pid: str, threshold: float, location: str, quantity: float, cost: float | None, unit: str = "bag") -> dict:
    return {
        **_view(pid, 0, threshold, pid.upper(), cost=cost),
        "unit": unit,
        "stock": [{"location_id": location, "quantity": quantity}] if quantity else [],
        "listings": [],
    }


async def _dashboard(products: list[dict], **scope) -> dict:
    with (
        patch(f"{REPO}.fetch_products", return_value=products),
        patch(f"{REPO}.fetch_all_locations", return_value=[SHOP, GODOWN]),
        patch(f"{REPO}.fetch_movements", return_value=[]),
        patch(f"{REPO}.fetch_purchases", return_value=[]),
        patch(f"{REPO}.fetch_all_movements", return_value=[]),
        patch(f"{REPO}.count_sync_failures", return_value=2),
    ):
        return await dashboard.build_dashboard(DEALER, **scope)


@pytest.mark.asyncio
async def test_the_dashboard_totals():
    products = [
        _stocked("a", 0, "shop", 4, 10),
        _stocked("b", 1, "godown", 6, None),
        _stocked("c", 2, "shop", 0, 2.5, unit="unit"),
    ]
    result = await _dashboard(products)
    # b holds 6 in the godown but none at the default shop, so it is out of stock for the marketplace (D8)
    assert result["totals"] == {
        "products": 3,
        "stock_by_unit": [{"unit": "bag", "quantity": 10}, {"unit": "unit", "quantity": 0}],
        "low_stock": 0,
        "out_of_stock": 2,
        "inventory_value": 40.0,
    }
    assert (result["units"], result["unit"]) == (["bag", "unit"], "bag")
    assert result["sync_failures"] == 2
    assert len(result["trend"]) == 30
    godown = await _dashboard(products, location_id="godown")
    assert godown["totals"]["stock_by_unit"][0] == {"unit": "bag", "quantity": 6}
    assert godown["totals"]["inventory_value"] == 0
