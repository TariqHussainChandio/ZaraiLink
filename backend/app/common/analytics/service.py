"""Analytics service: gathers and computes each role's dashboard numbers."""

import asyncio
from collections import defaultdict

from app.auth.dependencies import AuthenticatedUser
from app.common.analytics import repository as repo
from app.common.consultations import service as consultations_service
from app.common.marketplace import service as marketplace_service
from app.common.orders import service as orders_service
from app.common.reviews import service as reviews_service
from app.farmer import service as farmer_service
from app.inventory import service as inventory_service


# Turns an ISO date into its year-month key.
def _month_key(iso: str) -> str:
    return iso[:7]  # "YYYY-MM"


def _group_by_month(dates: list[str]) -> list[dict]:
    """Buckets ISO timestamps by month, sorted ascending, capped to the most recent 6 months."""
    counts: dict[str, int] = defaultdict(int)
    for d in dates:
        counts[_month_key(d)] += 1
    months = sorted(counts.items())[-6:]
    return [{"month": month, "value": value} for month, value in months]


def _accumulate_product_stats(orders: list[dict], acc: dict[str, dict]) -> None:
    """Units/revenue per listing from an order's line items, keyed by listing id."""
    for order in orders:
        for item in order.get("order_items", []):
            listing_id = item.get("listing_id")
            if not listing_id:
                continue
            entry = acc.setdefault(
                listing_id,
                {
                    "listingId": listing_id,
                    "title": (item.get("listing") or {}).get("title", "Listing"),
                    "unitsSold": 0,
                    "revenue": 0,
                },
            )
            entry["unitsSold"] += item["quantity"]
            entry["revenue"] += item["quantity"] * item["unit_price"]


# Returns the best-selling products, most units first.
def _top_products(acc: dict[str, dict], limit: int = 5) -> list[dict]:
    return sorted(acc.values(), key=lambda p: p["unitsSold"], reverse=True)[:limit]


# Counts the listings that are active.
def _count_active(listings: list[dict]) -> int:
    return sum(1 for row in listings if row["status"] == "active")


def _count_pending(orders: list[dict]) -> int:
    """Orders the seller still has to act on (the dashboard's "Pending Orders")."""
    return sum(1 for order in orders if order["status"] == "pending")


def _count_ready(orders: list[dict]) -> int:
    """Orders packed and waiting for the seller to dispatch them (D5, A4), when the stock leaves."""
    return sum(1 for order in orders if order["status"] == "ready")


# Builds the farmer dashboard: listing views, listings, orders and sales.
async def fetch_farmer_analytics(user: AuthenticatedUser) -> dict:
    # Each read below is independent of the others (none depends on another's result), so they
    # run concurrently rather than as four sequential round trips.
    farms, orders, consultations, listings = await asyncio.gather(
        farmer_service.fetch_farms(user),
        orders_service.fetch_orders_for_user(user, "seller"),
        consultations_service.fetch_for_user(user),
        repo.fetch_own_listings(user.access_token, user.id),
    )
    listing_ids = [row["id"] for row in listings]

    view_counts, *crop_lists = await asyncio.gather(
        marketplace_service.fetch_listing_view_counts(user, listing_ids),
        *(farmer_service.fetch_farm_crops(user, farm["id"]) for farm in farms),
    )
    total_listing_views = sum(view_counts.values())
    crop_count = sum(len(crops) for crops in crop_lists)

    # "Sales"/"popular products" reflect completed orders only — a pending/cancelled order
    # isn't a real sale yet.
    completed_orders = [o for o in orders if o["status"] == "completed"]
    product_stats: dict[str, dict] = {}
    _accumulate_product_stats(completed_orders, product_stats)

    return {
        "totalListingViews": total_listing_views,
        "activeListings": _count_active(listings),
        "pendingOrders": _count_pending(orders),
        "readyToDispatch": _count_ready(orders),
        "totalOrders": len(orders),
        "totalSales": sum(o["total"] for o in completed_orders),
        "popularProducts": _top_products(product_stats),
        "farmCount": len(farms),
        "cropCount": crop_count,
        "openConsultations": sum(1 for c in consultations if c["status"] in ("requested", "accepted", "in_progress")),
        "resolvedConsultations": sum(1 for c in consultations if c["status"] in ("resolved", "closed")),
    }


# Builds the dealer dashboard: sales, orders, listings and stock figures.
async def fetch_dealer_analytics(user: AuthenticatedUser) -> dict:
    # Stock figures come from the IMS through its public service, never from the inventory tables (contract "Inventory
    # entry", BR-03/04: dealer inventory is dealer-only and the IMS owns it). The stores and suppliers counts use the
    # same legacy reads the dealer's store and supplier screens use, so the dashboard and those lists always agree.
    orders, summary, stores, suppliers, listings = await asyncio.gather(
        orders_service.fetch_orders_for_user(user, "seller"),
        inventory_service.fetch_dealer_inventory_summary(user),
        inventory_service.legacy_list_stores(user),
        inventory_service.legacy_list_suppliers(user),
        repo.fetch_own_listings(user.access_token, user.id),
    )

    completed_orders = [o for o in orders if o["status"] == "completed"]
    product_stats: dict[str, dict] = {}
    _accumulate_product_stats(completed_orders, product_stats)

    # The chart shows units sold per month, as before the IMS; a return is already negative in the summary.
    movement_by_month: dict[str, float] = defaultdict(float)
    for row in summary["sales"]:
        movement_by_month[_month_key(row["created_at"])] += row["quantity"]
    inventory_movement = [{"month": month, "value": value} for month, value in sorted(movement_by_month.items())[-6:]]

    sales_by_month: dict[str, float] = defaultdict(float)
    for order in completed_orders:
        sales_by_month[_month_key(order["created_at"])] += order["total"]

    return {
        "totalSales": sum(o["total"] for o in completed_orders),
        "totalOrders": len(orders),
        "activeListings": _count_active(listings),
        "pendingOrders": _count_pending(orders),
        "readyToDispatch": _count_ready(orders),
        "inventoryMovement": inventory_movement,
        "lowStockCount": summary["low_stock_count"],
        "bestSellers": _top_products(product_stats),
        "storeCount": len(stores),
        "supplierCount": len(suppliers),
        "salesByMonth": [{"month": month, "value": value} for month, value in sorted(sales_by_month.items())[-6:]],
    }


# Builds the expert dashboard from their consultations and reviews.
async def fetch_expert_analytics(user: AuthenticatedUser) -> dict:
    consultations, reviews = await asyncio.gather(
        consultations_service.fetch_for_expert(user),
        reviews_service.fetch_reviews_for_expert(user.id),
    )

    completed = [c for c in consultations if c["status"] in ("resolved", "closed")]
    average_rating = (sum(r["rating"] for r in reviews) / len(reviews)) if reviews else 0

    return {
        "totalConsultations": len(consultations),
        "completedConsultations": len(completed),
        "averageRating": average_rating,
        "reviewCount": len(reviews),
        "consultationsByMonth": _group_by_month([c["created_at"] for c in consultations]),
    }


# Builds the admin dashboard: users, listings, orders, payments, reports and experts.
async def fetch_admin_analytics(user: AuthenticatedUser) -> dict:
    profiles, listings, orders, payments, reports, experts, consultations = await asyncio.gather(
        repo.fetch_all_profiles_summary(user.access_token),
        repo.fetch_all_listings_status(user.access_token),
        repo.fetch_all_orders_summary(user.access_token),
        repo.fetch_all_payments_summary(user.access_token),
        repo.fetch_all_reports_status(user.access_token),
        repo.fetch_all_experts_status(user.access_token),
        repo.fetch_all_consultations_status(user.access_token),
    )

    users_by_role: dict[str, int] = defaultdict(int)
    for row in profiles:
        users_by_role[row["role"]] += 1

    payments_by_status: dict[str, int] = defaultdict(int)
    payments_total = 0.0
    for row in payments:
        payments_by_status[row["status"]] += 1
        if row["status"] == "successful":
            payments_total += row["amount"]

    reports_by_status: dict[str, int] = defaultdict(int)
    for row in reports:
        reports_by_status[row["status"]] += 1

    resolved_consultations = sum(1 for c in consultations if c["status"] in ("resolved", "closed"))

    return {
        "userGrowth": _group_by_month([p["created_at"] for p in profiles]),
        "usersByRole": dict(users_by_role),
        "totalListings": len(listings),
        "activeListings": sum(1 for listing in listings if listing["status"] == "active"),
        "orderVolume": _group_by_month([o["created_at"] for o in orders]),
        "totalOrders": len(orders),
        "paymentsByStatus": dict(payments_by_status),
        "paymentsTotal": payments_total,
        "reportsByStatus": dict(reports_by_status),
        "pendingExpertVerifications": sum(1 for e in experts if e["verification_status"] == "pending"),
        "approvedExperts": sum(1 for e in experts if e["verification_status"] == "approved"),
        "consultationResolutionRate": (resolved_consultations / len(consultations)) if consultations else 0,
    }
