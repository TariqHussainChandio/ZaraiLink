import { apiFetch } from '../../../services/api/client';
import * as reviewsService from './reviewsService';
import {
  createConsultationReview,
  createReview,
  fetchReviewByConsultationId,
  fetchReviewByOrderId,
  fetchReviewById,
  fetchReviewsForExpert,
  fetchReviewsForListing,
  fetchReviewsForSeller,
} from './reviewsService';

jest.mock('../../../services/api/client');

const mockApiFetch = apiFetch as jest.MockedFunction<typeof apiFetch>;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('createReview', () => {
  it('POSTs order/listing/rating/comment — never a client-derived sellerId', async () => {
    mockApiFetch.mockResolvedValue({});
    await createReview('order-1', 'listing-1', 5, 'Great produce');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/reviews', {
      method: 'POST',
      body: { order_id: 'order-1', listing_id: 'listing-1', rating: 5, comment: 'Great produce', photos: [] },
    });
  });

  it('accepts a null listingId and comment', async () => {
    mockApiFetch.mockResolvedValue({});
    await createReview('order-1', null, 3, null);
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/reviews', {
      method: 'POST',
      body: { order_id: 'order-1', listing_id: null, rating: 3, comment: null, photos: [] },
    });
  });
});

describe('reads', () => {
  it('fetchReviewById fetches a single review', async () => {
    mockApiFetch.mockResolvedValue({});
    await fetchReviewById('review-1');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/reviews/review-1');
  });

  it('fetchReviewByOrderId fetches the review for an order', async () => {
    mockApiFetch.mockResolvedValue(null);
    await fetchReviewByOrderId('order-1');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/reviews/by-order/order-1');
  });

  it('fetchReviewsForListing fetches reviews for a listing', async () => {
    mockApiFetch.mockResolvedValue([]);
    await fetchReviewsForListing('listing-1');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/reviews/by-listing/listing-1');
  });

  it('fetchReviewsForSeller fetches reviews for a seller', async () => {
    mockApiFetch.mockResolvedValue([]);
    await fetchReviewsForSeller('seller-1');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/reviews/by-seller/seller-1');
  });

  it('fetchReviewsForExpert fetches reviews for an expert', async () => {
    mockApiFetch.mockResolvedValue([]);
    await fetchReviewsForExpert('expert-1');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/reviews/by-expert/expert-1');
  });

  it('fetchReviewByConsultationId fetches the review for a consultation', async () => {
    mockApiFetch.mockResolvedValue(null);
    await fetchReviewByConsultationId('consult-1');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/reviews/by-consultation/consult-1');
  });
});

describe('moderation', () => {
  // SRDS §14: an admin hides a review with a reason and can restore it; nobody deletes one, and the API has no route.
  it('offers no way to delete a review', () => {
    expect(Object.keys(reviewsService).filter(name => /delete/i.test(name))).toEqual([]);
  });
});

describe('createConsultationReview', () => {
  it('POSTs to the consultation review endpoint — never a client-derived expertId', async () => {
    mockApiFetch.mockResolvedValue({});
    await createConsultationReview('consult-1', 4, 'Helpful advice');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/reviews/consultation', {
      method: 'POST',
      body: { consultation_id: 'consult-1', rating: 4, comment: 'Helpful advice' },
    });
  });
});
