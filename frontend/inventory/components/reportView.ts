// Inventory: turns each report's API data into the charts, totals and rows the Reports tab draws.
import type { BarChartDatum } from '../../common/components';
import { statusMeta } from '../../common/constants/status';
import type { InventoryText } from '../i18n/translations';
import type { AnalyticsReport, PeriodReportName, PeriodReports } from '../types/inventory';
import { formatDayMonth, formatMoney, formatNet, formatQuantity } from './format';

// Each period report (B5) reduced to what the Reports tab draws: headline totals, charts, and tables of rows. The
// server computes every figure; this only chooses which ones to show and words them.

/** Which theme colour a chart's bars take: the scope's accent, stock coming in, or a warning. */
export type ChartTone = 'accent' | 'in' | 'warning';

// The shapes the Reports screen draws: charts, totals, rows and sections.
export interface ReportChart {
  title: string;
  data: BarChartDatum[];
  tone: ChartTone;
  /** Rupee values (formatted as money), otherwise quantities. */
  money?: boolean;
  empty: string;
}

interface ReportTotal {
  label: string;
  value: string;
}

export interface ReportRow {
  key: string;
  title: string;
  meta?: string;
  /** The row's one number, set in the figure face so columns line up. */
  figure: string;
  /** For the low and out of stock report: the SRDS §24 status, shown as a StatusBadge. */
  stock?: 'low_stock' | 'out_of_stock';
}

interface ReportSection {
  title: string;
  rows: ReportRow[];
  empty: string;
}

export interface ReportView {
  totals: ReportTotal[];
  /** A caveat about the figures, such as products left out of a total for having no cost price. */
  note?: string;
  charts: ReportChart[];
  sections: ReportSection[];
}

// The period reports the dealer can pick, in order; each one's words are `reports.options.<name>` (D21).
export const REPORT_NAMES: readonly PeriodReportName[] = [
  'stock-summary',
  'valuation',
  'movements-by-source',
  'low-out-of-stock',
  'supplier-purchases',
  'sales-split',
  'analytics',
];

// A chart stays readable on a phone at about a dozen bars; longer series are added up into that many groups.
const MAX_BARS = 12;
// A ranked chart (value, cost) shows the top few; the table below lists them all.
const TOP_BARS = 6;

// Joins the non-empty parts with dots.
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(' · ');

/** A daily series added up into at most MAX_BARS groups, each labelled by its first day. */
function grouped<T extends { date: string }>(points: T[], value: (point: T) => number): BarChartDatum[] {
  const size = Math.max(1, Math.ceil(points.length / MAX_BARS));
  const bars: BarChartDatum[] = [];
  for (let start = 0; start < points.length; start += size) {
    const group = points.slice(start, start + size);
    const [first] = group;
    if (first) bars.push({ label: formatDayMonth(first.date), value: group.reduce((sum, point) => sum + value(point), 0) });
  }
  return bars;
}

/** The highest few by a value, for a ranked chart; a zero value is left out (it draws no bar). */
function top<T>(rows: T[], value: (row: T) => number, label: (row: T) => string): BarChartDatum[] {
  return rows
    .filter(row => value(row) > 0)
    .sort((a, b) => value(b) - value(a))
    .slice(0, TOP_BARS)
    .map(row => ({ label: label(row), value: value(row) }));
}

// View of the stock summary report.
function stockSummary(report: PeriodReports['stock-summary'], t: InventoryText): ReportView {
  // The chart compares places, so it counts one unit: the one most of the stock is held in.
  const unit = report.totals[0]?.unit;
  const byLocation = new Map<string, number>();
  for (const row of report.rows) {
    if (row.unit === unit) byLocation.set(row.location_name, (byLocation.get(row.location_name) ?? 0) + row.quantity);
  }
  return {
    totals: report.totals.map(total => ({
      label: t('reportView.stockOnHand', { unit: total.unit }),
      value: formatQuantity(total.quantity),
    })),
    charts: [
      {
        title: [t('reportView.stockByLocation'), unit].filter(Boolean).join(' · '),
        data: [...byLocation].map(([label, value]) => ({ label, value })),
        tone: 'accent',
        empty: t('reportView.noStockAnywhere'),
      },
    ],
    sections: [
      {
        title: t('reportView.products'),
        empty: t('reportView.noProductsHoldStock'),
        rows: report.rows.map(row => ({
          key: `${row.product_id}-${row.location_id}`,
          title: row.name,
          meta: join(
            row.sku,
            row.location_name,
            t('reportView.in', { quantity: formatQuantity(row.period_in) }),
            t('reportView.out', { quantity: formatQuantity(row.period_out) }),
          ),
          figure: formatQuantity(row.quantity, row.unit),
        })),
      },
    ],
  };
}

// View of the stock valuation report.
function valuation(report: PeriodReports['valuation'], t: InventoryText): ReportView {
  const missing = report.products_without_cost;
  return {
    totals: [{ label: t('reportView.valueAtCost'), value: formatMoney(report.total_value) }],
    note:
      missing > 0
        ? t('reportView.noCostNote', { count: missing, n: formatQuantity(missing) })
        : undefined,
    charts: [
      {
        title: t('reportView.highestValue'),
        data: top(report.rows, row => row.value ?? 0, row => row.sku),
        tone: 'accent',
        money: true,
        empty: t('reportView.noValueYet'),
      },
    ],
    sections: [
      {
        title: t('reportView.products'),
        empty: t('reportView.noProductsHoldStock'),
        rows: report.rows.map(row => ({
          key: row.product_id,
          title: row.name,
          meta: join(
            row.sku,
            formatQuantity(row.quantity, row.unit),
            row.cost_price != null ? t('reportView.atCost', { price: formatMoney(row.cost_price) }) : t('reportView.noCostPrice'),
          ),
          figure: row.value != null ? formatMoney(row.value) : t('reportView.noCost'),
        })),
      },
    ],
  };
}

// View of the movements-by-source report.
function movementsBySource(report: PeriodReports['movements-by-source'], t: InventoryText): ReportView {
  const used = report.rows.filter(row => row.movements > 0);
  return {
    totals: [{ label: t('reportView.movements'), value: formatQuantity(report.rows.reduce((sum, row) => sum + row.movements, 0)) }],
    charts: [
      {
        title: t('reportView.movementsBySource'),
        data: used.map(row => ({ label: statusMeta('movement', row.source).label, value: row.movements })),
        tone: 'accent',
        empty: t('reportView.noStockMovedChart'),
      },
    ],
    sections: [
      {
        title: t('reportView.sources'),
        empty: t('reportView.noStockMoved'),
        rows: report.rows.map(row => ({
          key: row.source,
          title: statusMeta('movement', row.source).label,
          meta: join(
            t('reportView.movementCount', { count: row.movements, n: formatQuantity(row.movements) }),
            t('reportView.in', { quantity: formatQuantity(row.in) }),
            t('reportView.out', { quantity: formatQuantity(row.out) }),
          ),
          figure: formatNet(row.net),
        })),
      },
    ],
  };
}

// View of the low and out-of-stock report.
function lowOutOfStock(report: PeriodReports['low-out-of-stock'], t: InventoryText): ReportView {
  return {
    totals: [
      { label: t('reportView.lowStock'), value: formatQuantity(report.low_stock) },
      { label: t('reportView.outOfStock'), value: formatQuantity(report.out_of_stock) },
    ],
    charts: [
      {
        title: t('reportView.productsNeedingStock'),
        data:
          report.low_stock + report.out_of_stock > 0
            ? [
                { label: t('reportView.low'), value: report.low_stock },
                { label: t('reportView.outLabel'), value: report.out_of_stock },
              ]
            : [],
        tone: 'warning',
        empty: t('reportView.allAboveChart'),
      },
    ],
    sections: [
      {
        title: t('reportView.products'),
        empty: t('reportView.allAbove'),
        rows: report.rows.map(row => ({
          key: `${row.product_id}-${row.location_id ?? 'all'}`,
          title: row.name,
          meta: join(
            row.sku,
            row.location_name ?? null,
            t('reportView.reorderAt', { quantity: formatQuantity(row.reorder_threshold) }),
            // Cover only means something while there is stock; an empty shelf read "about 0 days left" (B5 walk).
            row.status === 'low_stock' && row.days_of_cover != null
              ? t('reportView.daysLeft', { days: formatQuantity(row.days_of_cover) })
              : null,
          ),
          figure: formatQuantity(row.quantity, row.unit),
          stock: row.status,
        })),
      },
    ],
  };
}

// View of the supplier purchases report.
function supplierPurchases(report: PeriodReports['supplier-purchases'], t: InventoryText): ReportView {
  return {
    totals: [
      { label: t('reportView.purchasesReceived'), value: formatQuantity(report.total_purchases) },
      ...report.totals.map(total => ({
        label: t('reportView.units', { unit: total.unit }),
        value: formatQuantity(total.quantity),
      })),
      { label: t('reportView.cost'), value: formatMoney(report.total_cost) },
    ],
    charts: [
      {
        title: t('reportView.costBySupplier'),
        data: top(report.rows, row => row.cost, row => row.supplier_name),
        tone: 'accent',
        money: true,
        empty: t('reportView.noCostedPurchases'),
      },
    ],
    sections: [
      {
        title: t('reportView.suppliers'),
        empty: t('reportView.noPurchasesReceived'),
        rows: report.rows.map(row => ({
          key: row.supplier_id ?? row.supplier_name,
          title: row.supplier_name,
          meta: join(
            t('reportView.purchaseCount', { count: row.purchases, n: formatQuantity(row.purchases) }),
            ...row.quantities.map(item => formatQuantity(item.quantity, item.unit)),
            row.lines_without_cost > 0
              ? t('reportView.linesWithoutCost', { count: row.lines_without_cost, n: formatQuantity(row.lines_without_cost) })
              : null,
          ),
          figure: formatMoney(row.cost),
        })),
      },
    ],
  };
}

// View of the marketplace against local sales report.
function salesSplit(report: PeriodReports['sales-split'], t: InventoryText): ReportView {
  const sold = report.marketplace_total + report.local_total;
  return {
    totals: [
      { label: t('reportView.marketplaceUnits'), value: formatQuantity(report.marketplace_total) },
      { label: t('reportView.localUnits'), value: formatQuantity(report.local_total) },
    ],
    charts: [
      {
        title: t('reportView.unitsByChannel'),
        data:
          sold > 0
            ? [
                { label: t('reportView.marketplace'), value: report.marketplace_total },
                { label: t('reportView.local'), value: report.local_total },
              ]
            : [],
        tone: 'accent',
        empty: t('reportView.nothingSoldChart'),
      },
      {
        title: t('reportView.unitsOverTime'),
        data: sold > 0 ? grouped(report.by_day, day => day.marketplace + day.local) : [],
        tone: 'accent',
        empty: t('reportView.nothingSoldChart'),
      },
    ],
    sections: [
      {
        title: t('reportView.products'),
        empty: t('reportView.nothingSold'),
        rows: report.by_product.map(row => ({
          key: row.product_id,
          title: row.name,
          meta: join(
            row.sku,
            t('reportView.marketplaceQuantity', { quantity: formatQuantity(row.marketplace) }),
            t('reportView.localQuantity', { quantity: formatQuantity(row.local) }),
          ),
          figure: formatQuantity(row.total),
        })),
      },
    ],
  };
}

// View of the analytics report (trend, movers, best sellers).
function analytics(report: AnalyticsReport, t: InventoryText): ReportView {
  const moved = report.trend.some(point => point.in > 0 || point.out > 0);
  // Rows for the fast or slow movers list.
  const moverRows = (rows: AnalyticsReport['fast_movers']): ReportRow[] =>
    rows.map(row => ({
      key: row.product_id,
      title: row.name,
      meta: join(row.sku, t('reportView.outQuantity', { quantity: formatQuantity(row.out_quantity) })),
      figure: t('reportView.aDay', { quantity: formatQuantity(row.daily_out) }),
    }));
  return {
    totals: [],
    charts: [
      {
        title: t('reportView.stockIn'),
        data: moved ? grouped(report.trend, point => point.in) : [],
        tone: 'in',
        empty: t('reportView.noStockIn'),
      },
      {
        title: t('reportView.stockOut'),
        data: moved ? grouped(report.trend, point => point.out) : [],
        tone: 'accent',
        empty: t('reportView.noStockOut'),
      },
    ],
    sections: [
      {
        title: t('reportView.bestSellers'),
        empty: t('reportView.nothingSold'),
        rows: report.best_sellers.map(row => ({
          key: row.product_id,
          title: row.name,
          meta: row.sku,
          figure: formatQuantity(row.quantity),
        })),
      },
      { title: t('reportView.fastMovers'), empty: t('reportView.noneWentOut'), rows: moverRows(report.fast_movers) },
      { title: t('reportView.slowMovers'), empty: t('reportView.noActive'), rows: moverRows(report.slow_movers) },
    ],
  };
}

/** The view of any period report, picked by its name. */
export function buildReportView<R extends PeriodReportName>(
  report: R,
  data: PeriodReports[R],
  t: InventoryText,
): ReportView {
  // Each case narrows `data` by the report's name; TypeScript cannot follow a generic through a switch, hence the casts.
  switch (report) {
    case 'stock-summary':
      return stockSummary(data as PeriodReports['stock-summary'], t);
    case 'valuation':
      return valuation(data as PeriodReports['valuation'], t);
    case 'movements-by-source':
      return movementsBySource(data as PeriodReports['movements-by-source'], t);
    case 'low-out-of-stock':
      return lowOutOfStock(data as PeriodReports['low-out-of-stock'], t);
    case 'supplier-purchases':
      return supplierPurchases(data as PeriodReports['supplier-purchases'], t);
    case 'sales-split':
      return salesSplit(data as PeriodReports['sales-split'], t);
    default:
      return analytics(data as AnalyticsReport, t);
  }
}
