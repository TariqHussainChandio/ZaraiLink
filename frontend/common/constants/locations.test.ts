import { i18n } from '../../config/i18n';
import { cropLabel } from './crops';
import { countryLabel, placeLabel, provinceLabel } from './locations';

// D21: a system option (province, country, crop) is stored in English and shown in the language of the moment; what a
// person typed (village, city) is shown exactly as typed.
describe('place and crop labels (D21)', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('reads a place line in English as it was stored', () => {
    expect(placeLabel({ village: 'Goth Ali', city: 'Hyderabad', province: 'Sindh', country: 'Pakistan' })).toBe(
      'Goth Ali, Hyderabad, Sindh, Pakistan',
    );
  });

  it('translates the province and the country in Urdu, and keeps the typed village and city as typed', async () => {
    await i18n.changeLanguage('ur');
    expect(placeLabel({ village: 'گوٹھ علی', city: 'Hyderabad', province: 'Sindh', country: 'Pakistan' })).toBe(
      'گوٹھ علی، Hyderabad، سندھ، پاکستان',
    );
    expect(provinceLabel('Punjab')).toBe('پنجاب');
    expect(countryLabel('Pakistan')).toBe('پاکستان');
  });

  it('leaves out empty parts, and shows a value saved before the lists existed as it was saved', async () => {
    await i18n.changeLanguage('ur');
    expect(placeLabel({ city: 'Multan', province: 'Sind', country: null })).toBe('Multan، Sind');
    expect(placeLabel({})).toBe('');
  });

  it('names a crop in the language shown, and a crop the table does not know by its stored name', async () => {
    expect(cropLabel('Wheat')).toBe('Wheat');
    await i18n.changeLanguage('ur');
    expect(cropLabel('Wheat')).toBe('گندم');
    expect(cropLabel('Sorghum')).toBe('Sorghum');
  });
});
