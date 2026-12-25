// ZaraiLink serves Pakistan only, so the country is never a field a person fills in. Provinces and territories come from
// a list, never free text, so "Sind", "sindh " and "Sindh" cannot become three places in a filter or a report.
import { commonText } from '../../config/commonText';

export const COUNTRY = 'Pakistan';

export const PROVINCES = [
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Islamabad Capital Territory',
  'Gilgit-Baltistan',
  'Azad Jammu and Kashmir',
] as const;

// Each province's name on screen: the stored value stays the English name (the filters and reports match on it), and
// only the label follows the language (D21).
const PROVINCE_KEYS: Record<(typeof PROVINCES)[number], string> = {
  Punjab: 'province.punjab',
  Sindh: 'province.sindh',
  'Khyber Pakhtunkhwa': 'province.khyberPakhtunkhwa',
  Balochistan: 'province.balochistan',
  'Islamabad Capital Territory': 'province.islamabad',
  'Gilgit-Baltistan': 'province.gilgitBaltistan',
  'Azad Jammu and Kashmir': 'province.azadKashmir',
};

/** A stored province in the language shown, read when it is called (at render). A value from before the list existed
 * ("Sind") is shown as it was saved. */
export function provinceLabel(value: string): string {
  const key = Object.prototype.hasOwnProperty.call(PROVINCE_KEYS, value) ? PROVINCE_KEYS[value as keyof typeof PROVINCE_KEYS] : null;
  return key ? commonText(key) : value;
}

/** The stored country in the language shown. Only Pakistan is offered; any other saved value shows as it was saved. */
export function countryLabel(value: string): string {
  return value === COUNTRY ? commonText('place.pakistan') : value;
}

/** A place line such as "Chak 12, Sargodha, Punjab, Pakistan", read in the language shown (D21). The province and the
 * country are system options, stored in English, so they are translated. The village and city are what the person
 * typed, so they stay exactly as typed. Empty parts are left out; nothing given reads as an empty string. The street
 * address is not part of it: screens show it on its own row. */
export function placeLabel(parts: {
  village?: string | null;
  city?: string | null;
  province?: string | null;
  country?: string | null;
}): string {
  return [
    parts.village,
    parts.city,
    parts.province ? provinceLabel(parts.province) : null,
    parts.country ? countryLabel(parts.country) : null,
  ]
    .filter(Boolean)
    .join(commonText('place.separator'));
}
