"""Units (D30, W2): bags, kilograms and sprayers are never added together. A figure summed over products is either
listed per unit, or counted in one unit the dealer picks.
"""

from collections import Counter, defaultdict
from collections.abc import Iterable


def unit_choice(products: Iterable[dict], wanted: str | None) -> tuple[list[str], str | None]:
    """The dealer's units, the most used first, and the one to sum: `wanted` when it is one of them, else the first."""
    counts = Counter(product["unit"] for product in products)
    units = sorted(counts, key=lambda unit: (-counts[unit], unit))
    return units, wanted if wanted in units else (units[0] if units else None)


def by_unit(amounts: Iterable[tuple[str, float]]) -> list[dict]:
    """(unit, quantity) pairs totalled per unit, the largest first."""
    totals: dict[str, float] = defaultdict(float)
    for unit, quantity in amounts:
        totals[unit] += quantity
    return [
        {"unit": unit, "quantity": round(total, 2) + 0.0}
        for unit, total in sorted(totals.items(), key=lambda item: (-item[1], item[0]))
    ]
