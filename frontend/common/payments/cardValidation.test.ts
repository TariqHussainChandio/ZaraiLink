import {
  cardFormValid,
  cardNumberError,
  cvcError,
  expiryError,
} from './cardValidation';

const now = new Date(2026, 11, 26); // December 2026

describe('card validation', () => {
  it('flags a card number that fails the checksum once it is full length', () => {
    expect(cardNumberError('4242 4242 4242 4242', false)).toBeNull();
    expect(cardNumberError('4242 4242 4242 4243', false)).toBe('luhn');
  });

  it('does not call a number still being typed wrong, but does after leaving the field', () => {
    expect(cardNumberError('4242 4242', false)).toBeNull();
    expect(cardNumberError('4242 4242', true)).toBe('incomplete');
    expect(cardNumberError('', true)).toBeNull();
  });

  it('flags a bad month straight away and a past date once complete', () => {
    expect(expiryError('3', false, now)).toBe('month');
    expect(expiryError('13', false, now)).toBe('month');
    expect(expiryError('00', false, now)).toBe('month');
    expect(expiryError('1', false, now)).toBeNull();
    expect(expiryError('11/26', false, now)).toBe('past');
    expect(expiryError('12/26', false, now)).toBeNull();
    expect(expiryError('01/30', false, now)).toBeNull();
    expect(expiryError('12', true, now)).toBe('incomplete');
  });

  it('wants three or four digits of security code', () => {
    expect(cvcError('12', false)).toBeNull();
    expect(cvcError('12', true)).toBe('incomplete');
    expect(cvcError('123', true)).toBeNull();
  });

  it('accepts the form only when every field is good', () => {
    expect(cardFormValid('4242 4242 4242 4242', '12/30', '123', now)).toBe(
      true,
    );
    expect(cardFormValid('4242 4242 4242 4243', '12/30', '123', now)).toBe(
      false,
    );
    expect(cardFormValid('4242 4242 4242 4242', '01/20', '123', now)).toBe(
      false,
    );
    expect(cardFormValid('4242 4242 4242 4242', '12/30', '12', now)).toBe(
      false,
    );
  });
});
