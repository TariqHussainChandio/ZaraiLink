/** The order number as people read it out: "ZL-000123". Latin digits and letters in both languages, so a buyer and a
 * seller say the same thing. */
export function orderNumberLabel(orderNumber: number): string {
  return `ZL-${String(orderNumber).padStart(6, '0')}`;
}
