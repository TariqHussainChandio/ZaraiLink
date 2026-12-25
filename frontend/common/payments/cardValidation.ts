// Format checks for the card form, so a wrong entry is flagged while it is typed. They mirror the gateway's own rules
// (`backend/app/common/payments/gateways/sandbox.py`); the server still decides. Each returns a message key or null.

export type CardFieldError = 'incomplete' | 'luhn' | 'month' | 'past' | null;

// The Luhn checksum every card number satisfies; it catches a mistyped digit.
const passesLuhn = (digits: string) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
};

/** `final` is true once the person leaves the field: a number still being typed is not "too short" yet. */
export function cardNumberError(text: string, final: boolean): CardFieldError {
  const digits = text.replace(/\D/g, '');
  if (digits === '') return null;
  if (digits.length < 13) return final ? 'incomplete' : null;
  if (digits.length < 16 && !final) return null; // 13 to 15 digits can still grow into a valid 16
  return passesLuhn(digits) ? null : 'luhn';
}

/** "MM/YY": the month is checked as soon as it is typed, the date once all four digits are in. */
export function expiryError(
  text: string,
  final: boolean,
  now: Date = new Date(),
): CardFieldError {
  const digits = text.replace(/\D/g, '');
  if (digits === '') return null;
  if (digits.length === 1) return Number(digits) > 1 ? 'month' : null;
  const month = Number(digits.slice(0, 2));
  if (month < 1 || month > 12) return 'month';
  if (digits.length < 4) return final ? 'incomplete' : null;
  const year = 2000 + Number(digits.slice(2));
  const expired =
    year < now.getFullYear() ||
    (year === now.getFullYear() && month < now.getMonth() + 1);
  return expired ? 'past' : null;
}

export function cvcError(text: string, final: boolean): CardFieldError {
  if (text === '') return null;
  return text.length < 3 && final ? 'incomplete' : null;
}

/** True when the whole card form is acceptable, which is what enables "Send code". */
export const cardFormValid = (
  number: string,
  expiry: string,
  cvc: string,
  now: Date = new Date(),
) =>
  number.replace(/\D/g, '').length >= 13 &&
  cardNumberError(number, true) === null &&
  expiry.replace(/\D/g, '').length === 4 &&
  expiryError(expiry, true, now) === null &&
  cvc.length >= 3;
