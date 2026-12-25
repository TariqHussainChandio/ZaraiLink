import { i18n } from '../../config/i18n';
import { formatArea, growthStageOptions, isValidArea, isValidDate, parseArea } from './forms';
import '../i18n/translations';

// The helpers take the translate function from the screen; here it is the farmer namespace in English.
const t = i18n.getFixedT('en', 'farmer');

describe('area', () => {
  it('accepts digits with one decimal point and an empty box', () => {
    expect(isValidArea('')).toBe(true);
    expect(isValidArea('2')).toBe(true);
    expect(isValidArea('2.5')).toBe(true);
    expect(parseArea('2.5')).toBe(2.5);
    expect(parseArea('  ')).toBeNull();
  });

  it('refuses a comma, letters and zero instead of saving nothing', () => {
    expect(isValidArea('2,5')).toBe(false);
    expect(isValidArea('1,200')).toBe(false);
    expect(isValidArea('two')).toBe(false);
    expect(isValidArea('0')).toBe(false);
  });
});

describe('dates', () => {
  it('accepts a real calendar day and an empty box', () => {
    expect(isValidDate('')).toBe(true);
    expect(isValidDate('2026-03-14')).toBe(true);
    expect(isValidDate('2028-02-29')).toBe(true);
  });

  it('refuses a wrong format and a day that does not exist', () => {
    expect(isValidDate('14-03-2026')).toBe(false);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
  });
});

describe('growthStageOptions', () => {
  it('lists the stages', () => {
    expect(growthStageOptions('', t).map(o => o.value)).toContain('Flowering');
  });

  it('keeps a stage saved before the list existed', () => {
    expect(growthStageOptions('Tillering', t)[0]).toEqual({ value: 'Tillering', label: 'Tillering' });
  });
});

describe('formatArea', () => {
  const units = [{ code: 'acre', label: 'Acre' }];

  it('reads the unit by its label', () => {
    expect(formatArea(10, 'acre', units, t)).toBe('10 Acre');
  });

  it('falls back to the saved code and to no unit', () => {
    expect(formatArea(2.5, 'kanal', units, t)).toBe('2.5 kanal');
    expect(formatArea(3, null, units, t)).toBe('3');
  });

  it('is null when no area is recorded', () => {
    expect(formatArea(null, 'acre', units, t)).toBeNull();
  });
});

describe('in Urdu (D21)', () => {
  const ur = i18n.getFixedT('ur', 'farmer');

  it('names acre, kanal and marla in Urdu and keeps the figure in Western digits', () => {
    const units = [
      { code: 'acre', label: 'Acre' },
      { code: 'marla', label: 'Marla' },
    ];
    expect(formatArea(10, 'acre', units, ur)).toBe('10 ایکڑ');
    expect(formatArea(2.5, 'marla', units, ur)).toBe('2.5 مرلہ');
  });

  it('labels the listed stages in Urdu but saves the English value, and shows an unlisted stage as typed', () => {
    const options = growthStageOptions('Tillering', ur);
    expect(options).toContainEqual({ value: 'Ready to harvest', label: 'کٹائی کے لیے تیار' });
    expect(options[0]).toEqual({ value: 'Tillering', label: 'Tillering' });
  });
});
