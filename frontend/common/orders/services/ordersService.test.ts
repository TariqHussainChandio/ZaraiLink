import { apiFetch } from '../../../services/api/client';
import type { CheckoutRequest } from '../../../services/api/generated/types.gen';
import {
  checkout,
  fetchOrderById,
  fetchOrderStatusHistory,
  fetchOrdersForUser,
  updateOrderStatus,
} from './ordersService';

jest.mock('../../../services/api/client');

const mockApiFetch = apiFetch as jest.MockedFunction<typeof apiFetch>;

const request: CheckoutRequest = {
  cart_items: [
    { listing_id: 'listing-1', quantity: 2 },
    { listing_id: 'listing-2', quantity: 1 },
  ],
  fulfilment: 'delivery',
  delivery_address: 'Chak 12, Canal Road',
  delivery_city: 'Sargodha',
  contact_phone: '+923001234567',
  buyer_note: null,
  expected_totals: { 'seller-1': 250, 'seller-2': 200 },
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('checkout', () => {
  it('posts the request as given, with an Idempotency-Key', async () => {
    mockApiFetch.mockResolvedValue([]);
    await checkout(request);

    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/orders/checkout', {
      method: 'POST',
      body: request,
      idempotencyKey: expect.stringMatching(/^zl-/),
    });
  });

  it('a retry of the same request reuses the Idempotency-Key, a different one or a later order gets a new one', async () => {
    mockApiFetch.mockRejectedValueOnce(new Error('lost')).mockResolvedValue([]);
    await expect(checkout(request)).rejects.toThrow('lost');
    await checkout(request); // the retry: same key as the lost attempt
    await checkout(request); // the key was released on success, so this is a new order
    await checkout({ ...request, delivery_address: 'Another house' });
    const keys = mockApiFetch.mock.calls.map(call => call[1]?.idempotencyKey);
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[1]);
    expect(keys[3]).not.toBe(keys[2]);
  });

  it('returns whatever orders the backend created', async () => {
    const orders = [{ id: 'order-1' }, { id: 'order-2' }];
    mockApiFetch.mockResolvedValue(orders);
    const result = await checkout(request);
    expect(result).toEqual(orders);
  });
});

describe('fetchOrdersForUser', () => {
  it('passes the buyer/seller segment as a query param', async () => {
    mockApiFetch.mockResolvedValue([]);
    await fetchOrdersForUser('buyer');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/orders', { query: { as: 'buyer' } });
  });

  it('supports the seller segment too', async () => {
    mockApiFetch.mockResolvedValue([]);
    await fetchOrdersForUser('seller');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/orders', { query: { as: 'seller' } });
  });
});

describe('fetchOrderById / fetchOrderStatusHistory', () => {
  it('fetches a single order', async () => {
    mockApiFetch.mockResolvedValue({});
    await fetchOrderById('order-1');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/orders/order-1');
  });

  it('fetches the status history', async () => {
    mockApiFetch.mockResolvedValue([]);
    await fetchOrderStatusHistory('order-1');
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/orders/order-1/status-history');
  });
});

describe('updateOrderStatus', () => {
  it('PATCHes only the requested destination state, no "from" or actor', async () => {
    mockApiFetch.mockResolvedValue(undefined);
    await updateOrderStatus('order-1', { to: 'confirmed' });
    expect(mockApiFetch).toHaveBeenCalledWith('/api/v1/orders/order-1/status', {
      method: 'PATCH',
      body: { to: 'confirmed' },
    });
  });
});
