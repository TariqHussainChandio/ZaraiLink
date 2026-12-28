import { i18n, registerTranslations } from './i18n';

registerTranslations('bidiTest', {
  en: { confirmed: '{{name}} confirmed your order.' },
  ur: { confirmed: '{{name}} نے تصدیق کر دی۔', heading: 'آرڈر' },
});

describe('Urdu text that opens with a Latin name (D21)', () => {
  afterAll(() => i18n.changeLanguage('en'));

  it('is marked right to left, and other text is left alone', async () => {
    expect(i18n.t('bidiTest:confirmed', { name: 'Ali' })).toBe('Ali confirmed your order.');
    await i18n.changeLanguage('ur');
    expect(i18n.t('bidiTest:confirmed', { name: 'Ali' })).toBe('\u200FAli نے تصدیق کر دی۔');
    expect(i18n.t('bidiTest:heading')).toBe('آرڈر');
  });
});
