"""Inventory reports and analytics (B5 sub-lane; SRDS §17, §18, §25): stock summary, valuation, movements by source,
low and out of stock, supplier purchases, the marketplace and local sales split, the movement analytics, and the
reconciliation.

Every read runs with the dealer's own token, so row-level security keeps a report to the dealer's own rows (BR-03/04,
§15). The figures are computed here from the ledger rows in the period: a dealer's movements over a year are a few
thousand rows, read in PostgREST pages (repository.REPORT_PAGE), and the same functions feed the CSV exports
(exports.py), so a downloaded file always matches what the screen shows.

A period is a range of whole Pakistan days, `from` and `to` inclusive, the last 30 days by default (the same days as the
dashboard trend and the ledger filter). Stock on hand and alerts are as of the moment the report is made; the period
says which movements are counted beside them. A `Scope` narrows a report to one of the dealer's places, and says which
unit a figure summed over products is counted in (D30, W2: unlike units are never added).
"""

import asyncio
from collections import defaultdict
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import get_args
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.auth.dependencies import AuthenticatedUser, require_dealer
from app.common.errors import AppHTTPException
from app.inventory import repository as repo
from app.inventory.alerts import alerts_for
from app.inventory.days import day_of, day_start, today
from app.inventory.products import product_view
from app.inventory.schemas import (
    AnalyticsReport,
    Day,
    LowOutOfStockReport,
    MovementsBySourceReport,
    MovementSource,
    ReconciliationReport,
    SalesSplitReport,
    StockSummaryReport,
    SupplierPurchasesReport,
    ValuationReport,
)
from app.inventory.units import by_unit, unit_choice

DEFAULT_DAYS = 30
# A year and a day covers any calendar year; a longer range is refused rather than read row by row.
MAX_DAYS = 366
MOVERS = 5
RECONCILIATION_FIGURES = (
    "marketplace_sales",
    "local_sales",
    "adjustments",
    "restocks_and_purchases",
    "losses",
    "transfers",
    "other",
    "ledger_total",
    "current_stock",
)
# A returned order comes back as ZARAILINK_RETURN, so marketplace figures count both and net to what stayed sold.
MARKETPLACE = ("ZARAILINK_ORDER", "ZARAILINK_RETURN")
LOCAL = "LOCAL_SALE"
# A transfer moves stock between the dealer's own places, not into or out of the business (as in the dashboard trend).
TRANSFER = "TRANSFER"
MOVEMENT_COLUMNS = "product_id,location_id,direction,source,quantity,created_at"

router = APIRouter()


@dataclass(frozen=True)
class Scope:
    """What a report is narrowed to: one place (None is every place) and one unit for sums over products."""

    location_id: str | None = None
    unit: str | None = None


EVERYWHERE = Scope()


# --- the period and the shared reads ----------------------------------------------------------------------------------


# The report's first and last day (default: the last days up to today); refuses a bad range.
def report_period(date_from: date | None, date_to: date | None) -> tuple[date, date]:
    to = date_to or today()
    start = date_from or to - timedelta(days=DEFAULT_DAYS - 1)
    if start > to:
        raise AppHTTPException(422, "The start date is after the end date", "validation_failed")
    if (to - start).days + 1 > MAX_DAYS:
        raise AppHTTPException(422, f"A report covers at most {MAX_DAYS} days", "validation_failed")
    return start, to


def _q(figure: float) -> float:
    """A quantity or an amount as the report shows it: two decimals. Every ledger quantity has at most two (B1), so a
    sum of them does too, but a float sum carries noise (0.1 + 0.2 is 0.30000000000000004) that must not reach a report
    or its CSV. Adding 0.0 turns a rounded -0.0 into 0.0."""
    return round(figure, 2) + 0.0


# Every day from `start` to `to`, inclusive.
def _days(start: date, to: date) -> list[date]:
    return [start + timedelta(days=offset) for offset in range((to - start).days + 1)]


# The period fields every report answer starts with.
def _envelope(start: date, to: date) -> dict:
    return {"from": start, "to": to, "generated_at": datetime.now(UTC).isoformat()}


# The day (YYYY-MM-DD) a movement happened on.
def _day_of(movement: dict) -> str:
    return day_of(movement["created_at"]).isoformat()


# Every movement of the dealer inside the period.
async def _movements(user: AuthenticatedUser, start: date, to: date, scope: Scope) -> list[dict]:
    # `to` is a whole day, so the bound is the start of the next one.
    return await repo.fetch_all_movements(
        user.access_token,
        day_start(start),
        day_start(to + timedelta(days=1)),
        MOVEMENT_COLUMNS,
        location_id=scope.location_id,
    )


async def _products(user: AuthenticatedUser) -> tuple[dict[str, dict], list[dict]]:
    """Every product as a ProductView keyed by id, and every place."""
    rows, locations = await asyncio.gather(
        repo.fetch_all_products(user.access_token), repo.fetch_all_locations(user.access_token)
    )
    default_id = next((place["id"] for place in locations if place["is_default"]), None)
    return {row["id"]: product_view(row, default_id) for row in rows}, locations


# What the scope holds of a product.
def _held(product: dict, scope: Scope) -> float:
    return sum(float(s["quantity"]) for s in product["stock"] if scope.location_id in (None, s["location_id"]))


def _one_unit(products: dict[str, dict], movements: list[dict], scope: Scope) -> tuple[dict, list[dict]]:
    """The movements of one unit's products, with the unit fields of the answer: what may be added together."""
    units, chosen = unit_choice(products.values(), scope.unit)
    of_unit = {pid for pid, product in products.items() if product["unit"] == chosen}
    return {"units": units, "unit": chosen}, [m for m in movements if m["product_id"] in of_unit]


# A product's SKU and name for a report row.
def _label(products: dict[str, dict], product_id: str) -> dict:
    product = products.get(product_id) or {}
    return {"product_id": product_id, "sku": product.get("sku", ""), "name": product.get("name", "")}


def _flows(movements: list[dict], key: Callable[[dict], object], skip_transfers: bool) -> dict:
    """Units in and out per `key` of a movement."""
    totals: dict = defaultdict(lambda: {"in": 0.0, "out": 0.0})
    for movement in movements:
        if skip_transfers and movement["source"] == TRANSFER:
            continue
        totals[key(movement)][movement["direction"]] += float(movement["quantity"])
    return totals


def _sold(movement: dict) -> float:
    """A sale's units, net: an `in` row under a sales source gives units back, so it counts against the sales."""
    quantity = float(movement["quantity"])
    return quantity if movement["direction"] == "out" else -quantity


# --- the reports ------------------------------------------------------------------------------------------------------


# Stock summary: each product's stock now and its units in and out in the period.
async def stock_summary(user: AuthenticatedUser, start: date, to: date, scope: Scope = EVERYWHERE) -> dict:
    (products, locations), movements = await asyncio.gather(_products(user), _movements(user, start, to, scope))
    location_names = {row["id"]: row["name"] for row in locations}
    flows = _flows(movements, lambda m: (m["product_id"], m["location_id"]), skip_transfers=False)
    rows = []
    for product in products.values():
        for stock in product["stock"]:
            if scope.location_id not in (None, stock["location_id"]):
                continue
            flow = flows.get((product["id"], stock["location_id"]), {"in": 0.0, "out": 0.0})
            rows.append(
                {
                    **_label(products, product["id"]),
                    "unit": product["unit"],
                    "location_id": stock["location_id"],
                    "location_name": location_names.get(stock["location_id"], ""),
                    "quantity": _q(stock["quantity"]),
                    "period_in": _q(flow["in"]),
                    "period_out": _q(flow["out"]),
                }
            )
    rows.sort(key=lambda r: (r["name"], r["location_name"]))
    return {**_envelope(start, to), "rows": rows, "totals": by_unit((r["unit"], r["quantity"]) for r in rows)}


async def valuation(user: AuthenticatedUser, start: date, to: date, scope: Scope = EVERYWHERE) -> dict:
    """Stock on hand at cost price (SRDS §18 inventory value, the dashboard's rule) per product, with the total."""
    (products, _), movements = await asyncio.gather(_products(user), _movements(user, start, to, scope))
    flows = _flows(movements, lambda m: m["product_id"], skip_transfers=True)
    rows = []
    for product in products.values():
        quantity = _q(_held(product, scope))
        # An inactive product is listed only while it still holds stock, which still has a value.
        if not product["is_active"] and quantity == 0:
            continue
        cost = product.get("cost_price")
        flow = flows.get(product["id"], {"in": 0.0, "out": 0.0})
        rows.append(
            {
                **_label(products, product["id"]),
                "unit": product["unit"],
                "quantity": quantity,
                "cost_price": float(cost) if cost is not None else None,
                "value": round(quantity * float(cost), 2) if cost is not None else None,
                "period_in": _q(flow["in"]),
                "period_out": _q(flow["out"]),
            }
        )
    return {
        **_envelope(start, to),
        "rows": rows,
        "total_value": round(sum(r["value"] for r in rows if r["value"] is not None), 2),
        "products_without_cost": sum(1 for r in rows if r["value"] is None and r["quantity"] != 0),
    }


async def movements_by_source(user: AuthenticatedUser, start: date, to: date, scope: Scope = EVERYWHERE) -> dict:
    """Totals per SRDS §24 source, every source listed (zero when unused) so a chart keeps the same bars."""
    (products, _), everything = await asyncio.gather(_products(user), _movements(user, start, to, scope))
    units, movements = _one_unit(products, everything, scope)
    flows = _flows(movements, lambda m: m["source"], skip_transfers=False)
    counts: dict[str, int] = defaultdict(int)
    for movement in movements:
        counts[movement["source"]] += 1
    rows = []
    for source in get_args(MovementSource):
        flow = flows.get(source, {"in": 0.0, "out": 0.0})
        rows.append(
            {
                "source": source,
                "in": _q(flow["in"]),
                "out": _q(flow["out"]),
                "net": _q(flow["in"] - flow["out"]),
                "movements": counts[source],
            }
        )
    return {**_envelope(start, to), **units, "rows": rows}


async def low_out_of_stock(user: AuthenticatedUser, start: date, to: date, scope: Scope = EVERYWHERE) -> dict:
    """The alert list (alerts.py: each place against the reorder threshold) with how fast each product went out of that
    place in the period."""
    (products, locations), movements = await asyncio.gather(_products(user), _movements(user, start, to, scope))
    active = [view for view in products.values() if view["is_active"]]
    flows = _flows(movements, lambda m: (m["product_id"], m["location_id"]), skip_transfers=True)
    days = (to - start).days + 1
    rows = []
    for alert in alerts_for(active, locations, scope.location_id):
        period_out = flows.get((alert["product_id"], alert["location_id"]), {"out": 0.0})["out"]
        daily_out = period_out / days
        # None, a blank cell, when there is no cover to count: out of stock ("0 days" would read as a figure), or
        # nothing went out in the period (no pace to divide by).
        cover = round(alert["quantity"] / daily_out, 1) if alert["quantity"] > 0 and daily_out > 0 else None
        rows.append(
            {
                **alert,
                "quantity": _q(alert["quantity"]),
                "period_out": _q(period_out),
                # A rate, not a quantity: three decimals keep a slow product's pace from reading as zero.
                "daily_out": round(daily_out, 3),
                "days_of_cover": cover,
            }
        )
    return {
        **_envelope(start, to),
        "rows": rows,
        "low_stock": sum(1 for r in rows if r["status"] == "low_stock"),
        "out_of_stock": sum(1 for r in rows if r["status"] == "out_of_stock"),
    }


async def supplier_purchases(user: AuthenticatedUser, start: date, to: date, scope: Scope = EVERYWHERE) -> dict:
    """Purchases received in the period (SRDS §17 suppliers), by supplier: how many, the quantities per unit, the
    cost. Narrowed to a place, only the lines delivered there count."""
    purchases, suppliers, (products, _) = await asyncio.gather(
        repo.fetch_received_purchases(user.access_token, day_start(start), day_start(to + timedelta(days=1))),
        repo.fetch_all_names(user.access_token, "inventory_suppliers"),
        _products(user),
    )
    names = {row["id"]: row["name"] for row in suppliers}
    groups: dict = defaultdict(lambda: {"purchases": 0, "amounts": [], "cost": 0.0, "lines_without_cost": 0})
    for purchase in purchases:
        items = [item for item in purchase.get("items") or [] if scope.location_id in (None, item.get("location_id"))]
        if not items:
            continue
        group = groups[purchase.get("supplier_id")]
        group["purchases"] += 1
        for item in items:
            quantity = float(item["quantity"])
            group["amounts"].append((products.get(item["product_id"], {}).get("unit", "unit"), quantity))
            if item.get("unit_cost") is None:
                group["lines_without_cost"] += 1
            else:
                group["cost"] += quantity * float(item["unit_cost"])
    rows = [
        {
            "supplier_id": supplier_id,
            # A purchase may have no supplier, or one since deleted (on delete set null).
            "supplier_name": names.get(supplier_id, "") if supplier_id else "No supplier",
            "purchases": group["purchases"],
            "quantities": by_unit(group["amounts"]),
            "cost": _q(group["cost"]),
            "lines_without_cost": group["lines_without_cost"],
        }
        for supplier_id, group in groups.items()
    ]
    rows.sort(key=lambda r: (-r["cost"], r["supplier_name"]))
    return {
        **_envelope(start, to),
        "rows": rows,
        "total_purchases": sum(r["purchases"] for r in rows),
        "totals": by_unit((q["unit"], q["quantity"]) for r in rows for q in r["quantities"]),
        "total_cost": _q(sum(r["cost"] for r in rows)),
    }


async def sales_split(user: AuthenticatedUser, start: date, to: date, scope: Scope = EVERYWHERE) -> dict:
    """Marketplace orders against local sales (SRDS §25 keeps the two sources apart) per day and per product."""
    (products, _), everything = await asyncio.gather(_products(user), _movements(user, start, to, scope))
    units, movements = _one_unit(products, everything, scope)
    by_day: dict = defaultdict(lambda: {"marketplace": 0.0, "local": 0.0})
    by_product: dict = defaultdict(lambda: {"marketplace": 0.0, "local": 0.0})
    for movement in movements:
        if movement["source"] not in (*MARKETPLACE, LOCAL):
            continue
        channel = "marketplace" if movement["source"] in MARKETPLACE else "local"
        by_day[_day_of(movement)][channel] += _sold(movement)
        by_product[movement["product_id"]][channel] += _sold(movement)
    days = [
        {"date": day.isoformat(), **{channel: _q(units) for channel, units in by_day[day.isoformat()].items()}}
        for day in _days(start, to)
    ]
    product_rows = [
        {
            **_label(products, product_id),
            "marketplace": _q(split["marketplace"]),
            "local": _q(split["local"]),
            "total": _q(split["marketplace"] + split["local"]),
        }
        for product_id, split in by_product.items()
    ]
    product_rows.sort(key=lambda r: (-r["total"], r["name"]))
    return {
        **_envelope(start, to),
        **units,
        "by_day": days,
        "by_product": product_rows,
        "marketplace_total": _q(sum(r["marketplace"] for r in product_rows)),
        "local_total": _q(sum(r["local"] for r in product_rows)),
    }


async def analytics(user: AuthenticatedUser, start: date, to: date, scope: Scope = EVERYWHERE) -> dict:
    """The daily in/out trend, the fastest and slowest movers among active products (units out per day, any outward
    source but transfers), and the best sellers (net units sold through either sales source)."""
    (products, _), everything = await asyncio.gather(_products(user), _movements(user, start, to, scope))
    units, movements = _one_unit(products, everything, scope)
    days = (to - start).days + 1
    daily = _flows(movements, _day_of, skip_transfers=True)
    trend = []
    for day in _days(start, to):
        flow = daily.get(day.isoformat(), {"in": 0.0, "out": 0.0})
        trend.append({"date": day.isoformat(), "in": _q(flow["in"]), "out": _q(flow["out"])})
    outflow = _flows(movements, lambda m: m["product_id"], skip_transfers=True)
    movers = [
        {
            **_label(products, view["id"]),
            "out_quantity": _q(outflow.get(view["id"], {"out": 0.0})["out"]),
            "daily_out": round(outflow.get(view["id"], {"out": 0.0})["out"] / days, 3),
        }
        for view in products.values()
        if view["is_active"] and view["unit"] == units["unit"]
    ]
    # The two lists never share a product. The active products are ranked by units out; the faster half (rounded up) may
    # be fast movers, but only those that moved at all, since a product that sold nothing is what the slow list is for.
    # Every product not in the fast list is a slow candidate, slowest first. Each list keeps at most MOVERS rows. So two
    # sellers make one fast and one slow mover, and a single product that sold is fast with no slow list.
    ranked = sorted(movers, key=lambda m: (-m["out_quantity"], m["name"]))
    fast = [m for m in ranked[: (len(ranked) + 1) // 2] if m["out_quantity"] > 0][:MOVERS]
    in_fast = {m["product_id"] for m in fast}
    slow = sorted((m for m in movers if m["product_id"] not in in_fast), key=lambda m: (m["out_quantity"], m["name"]))
    sold: dict[str, float] = defaultdict(float)
    for movement in movements:
        if movement["source"] in (*MARKETPLACE, LOCAL):
            sold[movement["product_id"]] += _sold(movement)
    best = sorted(
        ({**_label(products, pid), "quantity": _q(qty)} for pid, qty in sold.items() if _q(qty) > 0),
        key=lambda r: (-r["quantity"], r["name"]),
    )
    return {
        **_envelope(start, to),
        **units,
        "trend": trend,
        "fast_movers": fast,
        "slow_movers": slow[:MOVERS],
        "best_sellers": best[:MOVERS],
    }


async def reconciliation(user: AuthenticatedUser) -> dict:
    """inventory_reconciliation() per product (SRDS §25), named, the unbalanced ones first: those are what the dealer
    has to look into (a sync event still pending, SRDS §53.39, or a stock row changed outside the stock functions)."""
    rows, (products, _) = await asyncio.gather(repo.fetch_reconciliation(user.access_token), _products(user))
    # PostgREST sends numeric as 0 or -3.0 alike; every figure is a two-decimal float like the other reports', so the
    # CSV writes 0.0 beside -3.0.
    named = [
        {
            **{key: _q(float(value)) if key in RECONCILIATION_FIGURES else value for key, value in row.items()},
            **_label(products, row["product_id"]),
        }
        for row in rows
    ]
    named.sort(key=lambda r: (r["balanced"], r["name"]))
    return {
        "generated_at": datetime.now(UTC).isoformat(),
        "unbalanced": sum(1 for r in named if not r["balanced"]),
        "rows": named,
    }


# The reconciliation report with the period signature (the period is ignored).
async def _reconciliation_report(user: AuthenticatedUser, _start: date, _to: date, _scope: Scope = EVERYWHERE) -> dict:
    # The ledger must add up to the stock on hand, which is cumulative, so a period cannot narrow it.
    return await reconciliation(user)


# Every report by its name, with one signature, for the exports.
REPORTS: dict[str, Callable[[AuthenticatedUser, date, date, Scope], Awaitable[dict]]] = {
    "stock-summary": stock_summary,
    "valuation": valuation,
    "movements-by-source": movements_by_source,
    "low-out-of-stock": low_out_of_stock,
    "supplier-purchases": supplier_purchases,
    "sales-split": sales_split,
    "analytics": analytics,
    "reconciliation": _reconciliation_report,
}


# --- routes -----------------------------------------------------------------------------------------------------------


async def period_query(
    date_from: Day | None = Query(
        None, alias="from", description="First day (Pakistan), inclusive (default: `to` - 29)"
    ),
    date_to: Day | None = Query(None, alias="to", description="Last day (Pakistan), inclusive (default: today)"),
) -> tuple[date, date]:
    """`from` and `to` of every report route, resolved to the period (report_period)."""
    return report_period(date_from, date_to)


def scope_query(
    location_id: UUID | None = Query(None, description="One of the dealer's places (default: every place)"),
    unit: str | None = Query(None, description="The unit sums over products are counted in (default: the most used)"),
) -> Scope:
    return Scope(str(location_id) if location_id else None, unit)


# GET: the stock summary report.
@router.get("/reports/stock-summary", response_model=StockSummaryReport)
async def get_stock_summary(
    user: AuthenticatedUser = Depends(require_dealer),
    period: tuple[date, date] = Depends(period_query),
    scope: Scope = Depends(scope_query),
) -> dict:
    return await stock_summary(user, *period, scope)


# GET: the stock valuation report.
@router.get("/reports/valuation", response_model=ValuationReport)
async def get_valuation(
    user: AuthenticatedUser = Depends(require_dealer),
    period: tuple[date, date] = Depends(period_query),
    scope: Scope = Depends(scope_query),
) -> dict:
    return await valuation(user, *period, scope)


# GET: the movements-by-source report.
@router.get("/reports/movements-by-source", response_model=MovementsBySourceReport)
async def get_movements_by_source(
    user: AuthenticatedUser = Depends(require_dealer),
    period: tuple[date, date] = Depends(period_query),
    scope: Scope = Depends(scope_query),
) -> dict:
    return await movements_by_source(user, *period, scope)


# GET: the low and out-of-stock report.
@router.get("/reports/low-out-of-stock", response_model=LowOutOfStockReport)
async def get_low_out_of_stock(
    user: AuthenticatedUser = Depends(require_dealer),
    period: tuple[date, date] = Depends(period_query),
    scope: Scope = Depends(scope_query),
) -> dict:
    return await low_out_of_stock(user, *period, scope)


# GET: the supplier purchases report.
@router.get("/reports/supplier-purchases", response_model=SupplierPurchasesReport)
async def get_supplier_purchases(
    user: AuthenticatedUser = Depends(require_dealer),
    period: tuple[date, date] = Depends(period_query),
    scope: Scope = Depends(scope_query),
) -> dict:
    return await supplier_purchases(user, *period, scope)


# GET: the marketplace against local sales report.
@router.get("/reports/sales-split", response_model=SalesSplitReport)
async def get_sales_split(
    user: AuthenticatedUser = Depends(require_dealer),
    period: tuple[date, date] = Depends(period_query),
    scope: Scope = Depends(scope_query),
) -> dict:
    return await sales_split(user, *period, scope)


# GET: the analytics report (trend, fast and slow movers, best sellers).
@router.get("/reports/analytics", response_model=AnalyticsReport)
async def get_analytics(
    user: AuthenticatedUser = Depends(require_dealer),
    period: tuple[date, date] = Depends(period_query),
    scope: Scope = Depends(scope_query),
) -> dict:
    return await analytics(user, *period, scope)


# GET: the reconciliation report over the whole ledger.
@router.get("/reports/reconciliation", response_model=ReconciliationReport)
async def get_reconciliation_report(user: AuthenticatedUser = Depends(require_dealer)) -> dict:
    return await reconciliation(user)
