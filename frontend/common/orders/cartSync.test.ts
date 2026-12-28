// The phone's cart and the server's: guest lines merged once, edits sent up, another account's never.
import { connectCartSync, syncCart } from './cartSync';
import { deleteCartLine, fetchCart, mergeCart, putCartLine } from './services/cartService';
import { useAuthStore } from '../../state/authStore';
import { useCartStore } from '../../state/cartStore';

jest.mock('./services/cartService', () => ({
  fetchCart: jest.fn(),
  putCartLine: jest.fn(),
  deleteCartLine: jest.fn(),
  mergeCart: jest.fn(),
}));

const mockFetch = fetchCart as jest.Mock;
const mockPut = putCartLine as jest.Mock;
const mockDelete = deleteCartLine as jest.Mock;
const mockMerge = mergeCart as jest.Mock;

const item = { listingId: 'l-1', sellerId: 's-1', title: 'Wheat', price: 100, unit: 'kg', image: null };
const line = (quantity: number) => ({ listing_id: 'l-1', quantity, seller_id: 's-1', title: 'Wheat', unit: 'kg', price: 120, seen_price: 100 });

const signIn = (id: string | null, role = 'buyer') => useAuthStore.setState({ user: id ? ({ id } as never) : null, role: (id ? role : null) as never });
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

let stop: () => void = () => undefined;

beforeEach(async () => {
  stop();
  signIn(null);
  useCartStore.setState({ items: [], ownerId: null, unmerged: false });
  await settle();
  jest.clearAllMocks();
  mockFetch.mockResolvedValue([]);
  mockPut.mockResolvedValue(undefined);
  mockDelete.mockResolvedValue(undefined);
  mockMerge.mockResolvedValue([]);
});

afterAll(() => stop());

it('merges lines picked as a guest once, then shows the server cart', async () => {
  signIn('buyer-1');
  useCartStore.setState({ ownerId: 'buyer-1', unmerged: true, items: [{ ...item, quantity: 2 }] });
  mockFetch.mockResolvedValue([line(2)]);
  await syncCart();
  await syncCart();
  expect(mockMerge).toHaveBeenCalledTimes(1);
  expect(mockMerge).toHaveBeenCalledWith([{ listing_id: 'l-1', quantity: 2 }]);
  expect(useCartStore.getState().items).toEqual([{ ...item, quantity: 2 }]);
});

it('takes the cart another phone left on the server', async () => {
  signIn('buyer-1');
  useCartStore.setState({ ownerId: 'buyer-1' });
  mockFetch.mockResolvedValue([line(3)]);
  await syncCart();
  expect(useCartStore.getState().items).toEqual([{ ...item, quantity: 3 }]);
  expect(mockPut).not.toHaveBeenCalled();
});

it('sends an added, changed and removed line up', async () => {
  signIn('buyer-1');
  useCartStore.setState({ ownerId: 'buyer-1' });
  stop = connectCartSync();
  await settle();
  useCartStore.getState().addItem(item, 1);
  useCartStore.getState().updateQuantity('l-1', 4);
  await settle();
  expect(mockPut).toHaveBeenLastCalledWith('l-1', 4);
  useCartStore.getState().removeItem('l-1');
  await settle();
  expect(mockDelete).toHaveBeenCalledWith('l-1');
});

it('keeps a change made offline and sends it on the next sync', async () => {
  signIn('buyer-1');
  useCartStore.setState({ ownerId: 'buyer-1' });
  stop = connectCartSync();
  await settle();
  mockPut.mockRejectedValueOnce(new Error('offline'));
  useCartStore.getState().addItem(item, 1);
  await settle();
  mockPut.mockClear();
  await syncCart();
  expect(mockPut).toHaveBeenCalledWith('l-1', 1);
});

it('sends nothing for a guest, an expert, or a sign-out emptying the phone', async () => {
  stop = connectCartSync();
  useCartStore.getState().addItem(item, 1);
  signIn('expert-1', 'expert');
  useCartStore.setState({ ownerId: 'expert-1' });
  useCartStore.getState().clear();
  signIn(null);
  useCartStore.setState({ ownerId: null, items: [] });
  await settle();
  expect(mockPut).not.toHaveBeenCalled();
  expect(mockDelete).not.toHaveBeenCalled();
  expect(mockFetch).not.toHaveBeenCalled();
});

it("does not send one account's queued lines after another has signed in", async () => {
  signIn('buyer-1');
  useCartStore.setState({ ownerId: 'buyer-1' });
  stop = connectCartSync();
  await settle();
  let release: () => void = () => undefined;
  // The first line's request is still out when the account changes.
  mockPut.mockImplementationOnce(() => new Promise<void>(resolve => (release = resolve)));
  useCartStore.setState({ items: [{ ...item, quantity: 1 }, { ...item, listingId: 'l-2', quantity: 1 }] });
  await settle();
  signIn('buyer-2');
  release();
  await settle();
  expect(mockPut).toHaveBeenCalledTimes(1);
});
