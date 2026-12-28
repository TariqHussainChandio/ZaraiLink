// Inventory: reads the expiry month printed on a bag.

/**
 * "08/2027" (also "8/27", "0827") is the last day of that month, the day the goods may still be sold. Null for anything
 * that is not a month and a year.
 */
export function expiryFromMonth(text: string): string | null {
  const match = /^\s*(\d{1,2})\s*[/.-]?\s*(\d{4}|\d{2})\s*$/.exec(text);
  if (!match) return null;
  const [, monthText = '', yearText = ''] = match;
  const month = Number(monthText);
  const year = yearText.length === 2 ? 2000 + Number(yearText) : Number(yearText);
  if (month < 1 || month > 12) return null;
  // Day 0 of the next month is the last day of this one.
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}
