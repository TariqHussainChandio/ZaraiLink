import { expiryFromMonth } from './expiry';

test('a month on a bag is its last day', () => {
  expect(expiryFromMonth('08/2027')).toBe('2027-08-31');
  expect(expiryFromMonth('2/28')).toBe('2028-02-29');
  expect(expiryFromMonth('1227')).toBe('2027-12-31');
});

test('anything else is not a date', () => {
  for (const text of ['', '13/2027', '0/27', '2027', 'Aug 27', '08/202']) expect(expiryFromMonth(text)).toBeNull();
});
