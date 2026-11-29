import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { i18n } from '../../../config/i18n';
import { RatingSummary } from './RatingSummary';
import { ReviewCard } from './ReviewCard';
import type { Review, ReviewWithBuyer } from '../types/reviews';

const review = (rating: number, overrides: Partial<ReviewWithBuyer> = {}): ReviewWithBuyer =>
  ({
    id: `review-${rating}`,
    rating,
    comment: null,
    created_at: '2020-01-05T00:00:00.000Z',
    hidden_at: null,
    hidden_reason: null,
    buyer: null,
    ...overrides,
  }) as ReviewWithBuyer;

beforeEach(async () => {
  await i18n.changeLanguage('ur');
});

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('Reviews in Urdu (D21)', () => {
  it('says there are no reviews yet in Urdu', async () => {
    await render(<RatingSummary reviews={[]} />);
    expect(screen.getByText('ابھی کوئی ریویو نہیں')).toBeTruthy();
  });

  it('counts the reviews in Urdu, the average in Western digits', async () => {
    await render(<RatingSummary reviews={[review(4), review(5)] as Review[]} />);
    expect(screen.getByText('4.5 (2 ریویوز)')).toBeTruthy();
    expect(screen.getByLabelText('5 میں سے 5 ستارے')).toBeTruthy();
  });

  it('tells the author in Urdu that a moderator hid the review, with the reason as written', async () => {
    await render(<ReviewCard review={review(2, { hidden_at: '2020-01-06T00:00:00.000Z', hidden_reason: 'Abusive language' })} />);
    expect(screen.getByText('ماڈریٹر نے چھپا دیا')).toBeTruthy();
    expect(screen.getByText(/وجہ: Abusive language/)).toBeTruthy();
    expect(screen.getByText('ایک خریدار')).toBeTruthy();
  });
});
