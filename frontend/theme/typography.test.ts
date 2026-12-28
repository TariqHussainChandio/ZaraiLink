import { lightTheme, themeForLanguage } from './themes';
import { typography, urduTypography } from './typography';

describe('fitText (D21)', () => {
  it('leaves English as it is', () => {
    expect(lightTheme.fitText('Place order')).toBe('Place order');
  });

  it('ends Urdu with one space, so Android keeps the last word of a box that hugs its words', () => {
    const urdu = themeForLanguage(lightTheme, 'ur');
    expect(urdu.fitText('آرڈر دیں')).toBe('آرڈر دیں ');
    expect(urdu.fitText('آرڈر دیں ')).toBe('آرڈر دیں ');
    expect(urdu.fitText('')).toBe('');
  });

  it('keeps a short label on one line in Urdu only, so English can still wrap at a large font', () => {
    expect(lightTheme.singleLine).toBeUndefined();
    expect(themeForLanguage(lightTheme, 'ur').singleLine).toBe(1);
  });
});

describe('urduTypography (D21)', () => {
  it("sets every style with words in Noto Nastaliq Urdu, the font's full 2.5x height tall, with no tracking", () => {
    for (const name of ['display', 'headline', 'titleLg', 'titleBar', 'title', 'bodyLg', 'body', 'bodyStrong', 'label', 'caption'] as const) {
      expect(urduTypography[name]).toMatchObject({
        fontFamily: 'NotoNastaliqUrdu',
        fontSize: typography[name].fontSize,
        fontWeight: typography[name].fontWeight,
        lineHeight: Math.round(typography[name].fontSize * 2.5),
        letterSpacing: 0,
      });
    }
  });

  it('keeps the figure styles in the board face, because digits stay Western', () => {
    for (const name of ['figureXl', 'figureLg', 'price', 'figure', 'code'] as const) {
      expect(urduTypography[name]).toBe(typography[name]);
    }
  });
});
