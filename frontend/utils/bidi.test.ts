import { I18nManager } from 'react-native';
import { ltrText } from './bidi';

describe('ltrText', () => {
  const original = I18nManager.isRTL;
  afterEach(() => {
    I18nManager.isRTL = original;
  });

  it('leaves the text as it is in a left-to-right layout', () => {
    I18nManager.isRTL = false;
    expect(ltrText('0307 2478270')).toBe('0307 2478270');
  });

  it('isolates the text left to right in a right-to-left layout', () => {
    I18nManager.isRTL = true;
    expect(ltrText('0307 2478270')).toBe('⁦0307 2478270⁩');
  });
});
