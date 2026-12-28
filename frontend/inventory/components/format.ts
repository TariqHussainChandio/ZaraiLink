// Inventory: formatters for quantities, money, dates and stock status.
import { I18nManager } from 'react-native';
import type { StatusOf } from '../../common/constants/status';
import { commonText } from '../../config/commonText';
import { i18n } from '../../config/i18n';
import type { InventoryText } from '../i18n/translations';

// How the inventory system writes numbers and dates. Quantities can be fractional (kg of seed), so up to two decimals.
// Money too: a cost price is stored to the paisa (numeric(12, 2)), and the app's formatRs rounds to whole rupees, which
// showed a cost of 3200.55 as "Rs 3,201" and put the valuation out by the sum of the roundings (B5 decision). Whole
// amounts read exactly as formatRs writes them ("Rs 3,200"); only an amount with paisa shows them ("Rs 3,200.55").
const QUANTITY = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 });
const RUPEES = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 });
const RUPEES_AND_PAISA = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/**
 * A date formatter that follows the app's language (D21), never the phone's, so every screen writes a date the same way
 * (D29). The pieces come from en-PK; in Urdu the month and am/pm words come from the common namespace, as `utils/dates`
 * does for the rest of the app.
 */
function dateFormat(options: Intl.DateTimeFormatOptions): (date: Date) => string {
  const pk = new Intl.DateTimeFormat('en-PK', options);
  const monthNumber = new Intl.DateTimeFormat('en-PK', { month: 'numeric', timeZone: options.timeZone });
  const monthInWords = options.month === 'short' || options.month === 'long';
  return date => {
    if (i18n.language === 'en') return pk.format(date);
    return pk
      .formatToParts(date)
      .map(part => {
        if (part.type === 'month' && monthInWords) return commonText(`dates.month${monthNumber.format(date)}`);
        if (part.type === 'dayPeriod') return commonText(part.value.toLowerCase().startsWith('a') ? 'dates.am' : 'dates.pm');
        return part.value;
      })
      .join('');
  };
}

const DATE_TIME = dateFormat({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
// DATE_TIME and DATE read a moment (a timestamp) in the phone's own time zone. A calendar date with no time
// ("2026-10-19", a purchase's day) is written as it is, in UTC, so no offset can move it to the day before (A8 run).
const DATE = dateFormat({ day: 'numeric', month: 'short', year: 'numeric' });
const CALENDAR_DATE = dateFormat({ day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const CALENDAR_DAY_MONTH = dateFormat({ day: 'numeric', month: 'long', timeZone: 'UTC' });
const CALENDAR_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DAY = dateFormat({ day: 'numeric', timeZone: 'UTC' });
const DAY_MONTH = dateFormat({ day: 'numeric', month: 'numeric', timeZone: 'UTC' });
// A report's days are UTC dates ("2026-10-11"), so they are written in UTC or a negative offset would show the day before.
const REPORT_DAY = dateFormat({ day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

// A quantity with its unit, such as "12.5 kg".
export function formatQuantity(quantity: number, unit?: string): string {
  return unit ? `${QUANTITY.format(quantity)} ${unit}` : QUANTITY.format(quantity);
}

// A right-to-left layout moves a leading sign behind its digits ("5+"); a left-to-right mark keeps it in front.
function signFirst(text: string): string {
  return I18nManager.isRTL ? `\u200E${text}` : text;
}

/** A signed quantity for a ledger line: "+12" in, "−3" out. */
export function formatSigned(quantity: number, direction: 'in' | 'out'): string {
  return signFirst(`${direction === 'in' ? '+' : '−'}${QUANTITY.format(quantity)}`);
}

/** A net figure that can go either way: "+12", "−3", "0". */
export function formatNet(quantity: number): string {
  if (quantity === 0) return QUANTITY.format(0);
  return signFirst(`${quantity > 0 ? '+' : '−'}${QUANTITY.format(Math.abs(quantity))}`);
}

// An amount in rupees, with paisa only when there are any.
export function formatMoney(amount: number): string {
  const paisa = Math.round(amount * 100) % 100 !== 0;
  return `Rs ${(paisa ? RUPEES_AND_PAISA : RUPEES).format(amount)}`;
}

// A timestamp as a short date and time in the phone's time zone.
export function formatDateTime(iso: string): string {
  return DATE_TIME(new Date(iso));
}

/** A timestamp's date in the phone's time zone, or a calendar date ("2026-10-19") as it is. */
export function formatDate(iso: string): string {
  return CALENDAR_ONLY.test(iso) ? CALENDAR_DATE(new Date(iso)) : DATE(new Date(iso));
}

/** A calendar date as words for a screen reader: "2 October" (a chart's day, not "2"). */
export function formatSpokenDay(isoDate: string): string {
  return CALENDAR_DAY_MONTH(new Date(isoDate));
}

/** The phone's own date today, "YYYY-MM-DD": the day a purchase is entered on, as the dealer sees it. The server would
 * otherwise date it by UTC, and a purchase at 04:50 in Pakistan read as bought the day before (A8 run). */
export function localIsoDate(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** The day of the month of a trend point's date ("2026-10-11"), for the chart's labels. */
export function formatDay(isoDate: string): string {
  return DAY(new Date(isoDate));
}

/** A short day and month ("11/10") for a report chart's bars: unique across a whole year, unlike the day alone. */
export function formatDayMonth(isoDate: string): string {
  return DAY_MONTH(new Date(isoDate));
}

/** The inclusive days a report covers: "12 Sept 2026 – 11 Oct 2026 (UTC days)". The API counts reports in whole UTC
 * days, so the label says so: around midnight in Pakistan they differ from the phone's dates (A8 run). */
export function formatReportRange(t: InventoryText, from: string, to: string): string {
  const start = REPORT_DAY(new Date(from));
  const end = REPORT_DAY(new Date(to));
  return t('dates.utcDays', { range: start === end ? start : `${start} – ${end}` });
}

/** A product's stock status by the SRDS §24 rule: nothing left is out; at or under its reorder threshold is low. For a
 * product as a whole, pass its default-location quantity (`productStatus`), as the alerts do. */
export function stockStatus(quantity: number, reorderThreshold: number): StatusOf<'stock'> {
  if (quantity <= 0) return 'out_of_stock';
  if (quantity <= reorderThreshold) return 'low_stock';
  return 'in_stock';
}

/** What one place holds of a product. */
export function levelAt(product: { stock?: { location_id: string; quantity: number }[] }, locationId: string): number {
  return product.stock?.find(level => level.location_id === locationId)?.quantity ?? 0;
}

interface Minimums {
  reorder_threshold: number;
  minimums?: { location_id: string; min_quantity: number }[];
}

/** The minimum a place was given of its own (D30 W3), or null when the product's reorder level applies there. */
export function minimumRule(product: Minimums, locationId: string): number | null {
  return product.minimums?.find(rule => rule.location_id === locationId)?.min_quantity ?? null;
}

/** The level a product is judged by at a place, as the alerts judge it (backend/app/inventory/alerts.py). */
export function minimumAt(product: Minimums, locationId: string): number {
  return minimumRule(product, locationId) ?? product.reorder_threshold;
}

/**
 * A product's status as the alert centre and the marketplace judge it: by the stock at the default location, the one
 * dispatch draws from (backend/app/inventory/alerts.py, D8), not the total over every location. Judging by the total
 * once showed "In stock" on a product while the header counted it as needing attention (B4 verification F3).
 */
export function productStatus(
  product: Minimums & { default_location_quantity: number },
  defaultLocationId?: string,
): StatusOf<'stock'> {
  const minimum = defaultLocationId ? minimumAt(product, defaultLocationId) : product.reorder_threshold;
  return stockStatus(product.default_location_quantity, minimum);
}
