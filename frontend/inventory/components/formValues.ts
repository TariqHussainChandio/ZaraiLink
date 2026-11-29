// Inventory: shared zod rules and converters for number and text form fields.
import { z } from 'zod';
import type { InventoryText } from '../i18n/translations';

// The text-field rules the inventory forms share. Fields hold the typed text; it becomes a number only on submit.
// They mirror the API's own checks (backend/app/inventory/schemas.py), so the dealer is told on the phone, field by
// field, instead of by a refused request.

// Digits with at most two decimals.
const NUMBER = /^\d+(\.\d{1,2})?$/;

/** What numeric(12, 2) holds: every quantity and amount stays below it (NUMERIC_LIMIT in the API). */
const NUMBER_LIMIT = 10_000_000_000;

/** The API's length caps on free text (NAME_MAX and the rest in schemas.py). */
export const TEXT_LIMITS = {
  name: 120,
  unit: 40,
  reference: 80,
  contact: 120,
  address: 300,
  text: 1000,
} as const;

/** A quantity or an amount, zero or more, up to two decimals; empty is allowed (the field is optional). The rules are
 * built from the translate function at render time, so the messages are in the language shown (D21). */
export function optionalNumber(t: InventoryText) {
  return z
    .string()
    .trim()
    .refine(value => value === '' || NUMBER.test(value), t('form.numberHint'))
    .refine(value => value === '' || Number(value) < NUMBER_LIMIT, t('form.tooLarge'));
}

/** A quantity that must be entered and be more than zero. */
export function positiveNumber(t: InventoryText) {
  return z
    .string()
    .trim()
    .refine(value => NUMBER.test(value) && Number(value) > 0, t('form.positive'))
    .refine(value => !NUMBER.test(value) || Number(value) < NUMBER_LIMIT, t('form.tooLarge'));
}

/** Free text the API caps at `max` characters; checked after trimming, as the API stores it. */
export function cappedText(t: InventoryText, max: number) {
  return z.string().refine(value => value.trim().length <= max, t('form.tooLong', { max }));
}

/** The typed text as a number, or null for an empty optional field. */
export function toNumberOrNull(value: string): number | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : Number(trimmed);
}

/** An optional text field as the API wants it: null when empty. */
export function toTextOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
