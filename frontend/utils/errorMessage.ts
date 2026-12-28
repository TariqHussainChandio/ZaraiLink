// Turns any error (API, Supabase, network) into a short message a user can act on.
import { commonText, lazyText } from '../config/commonText';
import { i18n } from '../config/i18n';
import { isApiError, type ApiErrorKind, type ErrorCode } from '../services/api/errors';

/**
 * One message per stable API error code. Typed by `ErrorCode`, so a code the backend adds to its OpenAPI document
 * (and therefore to the generated types) fails the type check until it has a message here.
 *
 * The voice (D15, "Content"): short, active, no "we" and no apology, and each says what to do next. The text is in the
 * common namespace and read in the language shown at that moment (D21).
 */
export const ERROR_CODE_MESSAGES: Record<ErrorCode, string> = lazyText({
  bad_request: 'errorCode.bad_request',
  unauthenticated: 'errorCode.unauthenticated',
  token_invalid: 'errorCode.token_invalid',
  code_expired: 'errorCode.code_expired',
  session_expired: 'errorCode.session_expired',
  auth_unavailable: 'errorCode.auth_unavailable',
  account_suspended: 'errorCode.account_suspended',
  account_not_approved: 'errorCode.account_not_approved',
  sign_in_again: 'errorCode.sign_in_again',
  insufficient_role: 'errorCode.insufficient_role',
  incorrect_password: 'errorCode.incorrect_password',
  forbidden: 'errorCode.forbidden',
  not_found: 'errorCode.not_found',
  conflict: 'errorCode.conflict',
  idempotency_in_progress: 'errorCode.idempotency_in_progress',
  idempotency_key_reused: 'errorCode.idempotency_key_reused',
  payload_too_large: 'errorCode.payload_too_large',
  validation_failed: 'errorCode.validation_failed',
  insufficient_stock: 'errorCode.insufficient_stock',
  listing_unavailable: 'errorCode.listing_unavailable',
  checkout_changed: 'errorCode.checkout_changed',
  invalid_transition: 'errorCode.invalid_transition',
  // A3b. The review step lists what is missing itself; the server's list is in English, which is never shown.
  application_incomplete: 'errorCode.application_incomplete',
  application_locked: 'errorCode.application_locked',
  rate_limited: 'errorCode.rate_limited',
  service_unavailable: 'errorCode.service_unavailable',
  server_error: 'errorCode.server_error',
  network: 'errorCode.network',
  timeout: 'errorCode.timeout',
  unknown: 'errorCode.unknown',
});

/** Used when a newer backend sends a code this build does not know yet. A network failure, a rejected sign-in, a missing
 * item (404), a clash (409), invalid input (422) and a server fault (5xx) each say something different to do. */
export const ERROR_KIND_MESSAGES: Record<ApiErrorKind, string> = lazyText({
  network: 'errorKind.network',
  timeout: 'errorKind.timeout',
  auth: 'errorKind.auth',
  forbidden: 'errorKind.forbidden',
  validation: 'errorKind.validation',
  notFound: 'errorKind.notFound',
  conflict: 'errorKind.conflict',
  rateLimited: 'errorKind.rateLimited',
  server: 'errorKind.server',
  unknown: 'errorKind.unknown',
});

// Read through a string index so an unknown code from a newer server falls through to the kind's message.
const byCode: Readonly<Record<string, string | undefined>> = ERROR_CODE_MESSAGES;

/** A request that never got an answer from outside our API client: supabase-js (sign-in, sign-up) and `fetch` itself. */
const NETWORK_FAILURE = /network request failed|failed to fetch|\bload failed|internet connection appears to be offline/i;

/** A field's name in the words a person uses: `stock_quantity` is "stock quantity", `category_id` is "category". The
 * server's field names, brackets and dots never reach the screen. */
function plainFieldName(loc: (string | number)[]): string | null {
  const name = [...loc].reverse().find((part): part is string => typeof part === 'string' && part !== 'body');
  if (!name) return null;
  return name
    .replace(/_id$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .trim()
    .toLowerCase();
}

// Joins names as "a, b and c" for a readable sentence.
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return commonText('error.joinNames', { names: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** "Check the stock quantity and price, then try again." for a validation failure that names fields; null when it names
 * none we can say in words. At most three are named. The field names are the server's English words, so in Urdu the
 * general validation message is shown instead of an English name inside an Urdu sentence (D21). */
function fieldsMessage(fields: { loc: (string | number)[] }[]): string | null {
  if (i18n.language !== 'en') return null;
  const names = [...new Set(fields.map(field => plainFieldName(field.loc)).filter((name): name is string => name !== null))].slice(0, 3);
  return names.length ? commonText('error.checkFields', { fields: joinNames(names) }) : null;
}

/**
 * The text a user sees for a failure.
 *
 * An `ApiError` is mapped from its stable `code`, never from the server's English title; a validation error that names
 * fields says which, in plain words. A connection that never reached anywhere reads as a connection problem whichever
 * client it came from. Anything else (an error from the Supabase SDK, a bug) keeps its own message, so a non-API failure
 * is never hidden behind a generic line; a value that is not an Error becomes the generic message.
 */
export function errorMessage(error: unknown): string {
  if (isApiError(error)) {
    if (error.code === 'validation_failed') return fieldsMessage(error.fields) ?? ERROR_CODE_MESSAGES.validation_failed;
    return byCode[error.code] ?? ERROR_KIND_MESSAGES[error.kind];
  }
  if (error instanceof Error && error.message) {
    return NETWORK_FAILURE.test(error.message) || error.name === 'AuthRetryableFetchError' ? ERROR_CODE_MESSAGES.network : error.message;
  }
  return ERROR_CODE_MESSAGES.unknown;
}
