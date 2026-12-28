// Keeps the phone's cart and the server's the same while a buyer is signed in (D28). The phone's store stays what the
// screens read and write, so the cart still works for a guest and offline; this sends its changes up and brings the
// server's cart down.
import { useAuthStore } from '../../state/authStore';
import { useCartStore, type CartItem } from '../../state/cartStore';
import { isApiError } from '../../services/api/errors';
import { deleteCartLine, fetchCart, mergeCart, putCartLine } from './services/cartService';
import type { CartLine } from './types/cart';

const BUYING_ROLES: readonly string[] = ['farmer', 'buyer', 'dealer']; // D9

/** Changes not yet accepted by the server, by listing id; 0 means removed. */
const pending = new Map<string, number>();
let queue: Promise<unknown> = Promise.resolve();
/** True while the server's cart is being written into the store, so that is not sent back to it. */
let applying = false;

function buyerId(): string | null {
  const { user, role } = useAuthStore.getState();
  return user && role && BUYING_ROLES.includes(role) ? user.id : null;
}

async function flush(): Promise<void> {
  for (const [listingId, quantity] of Array.from(pending)) {
    // Changed or cleared since the list was taken (another account signed in): not this request's to send.
    if (pending.get(listingId) !== quantity) continue;
    try {
      await (quantity > 0 ? putCartLine(listingId, quantity) : deleteCartLine(listingId));
    } catch (error) {
      // A refusal is final (the listing went); anything else, such as no network, is tried again next time.
      if (!(isApiError(error) && error.status === 422)) throw error;
    }
    if (pending.get(listingId) === quantity) pending.delete(listingId);
  }
}

const toItem = (line: CartLine): CartItem => ({
  listingId: line.listing_id,
  sellerId: line.seller_id,
  title: line.title,
  // The price the buyer last saw: the cart row compares today's with it.
  price: line.seen_price,
  unit: line.unit,
  image: line.image ?? null,
  quantity: line.quantity,
});

async function pull(userId: string): Promise<CartLine[]> {
  const { items, unmerged } = useCartStore.getState();
  if (unmerged) {
    await mergeCart(items.map(item => ({ listing_id: item.listingId, quantity: item.quantity })));
    useCartStore.setState({ unmerged: false });
  }
  await flush();
  const lines = await fetchCart();
  // Signed out or switched while waiting, or edited meanwhile: the phone's cart stays; the next pull settles it.
  if (buyerId() === userId && useCartStore.getState().ownerId === userId && pending.size === 0) {
    applying = true;
    useCartStore.setState({ items: lines.map(toItem) });
    applying = false;
  }
  return lines;
}

/** Sends what is waiting, then reads the server's cart into the phone's. One at a time, in order. */
export function syncCart(): Promise<CartLine[]> {
  const userId = buyerId();
  if (!userId || !useCartStore.persist.hasHydrated()) return Promise.resolve([]);
  const result = queue.then(() => pull(userId));
  queue = result.catch(() => undefined);
  return result;
}

// A background sync that fails (offline) keeps its changes for the next one; the cart screen shows its own failures.
function syncInBackground(): void {
  queue = syncCart().catch(() => undefined);
}

/** Call once on app mount, after connectCartToAuth. */
export function connectCartSync(): () => void {
  const stopCart = useCartStore.subscribe((state, previous) => {
    if (applying || !useCartStore.persist.hasHydrated()) return;
    const userId = buyerId();
    if (!userId || state.ownerId !== userId) return;
    if (previous.ownerId !== userId) {
      // Just claimed: another account's unsent changes must not follow, and a guest's lines are merged by the pull.
      pending.clear();
      syncInBackground();
      return;
    }
    const before = new Map(previous.items.map(item => [item.listingId, item.quantity]));
    let changed = false;
    for (const item of state.items) {
      if (before.get(item.listingId) !== item.quantity) {
        pending.set(item.listingId, item.quantity);
        changed = true;
      }
      before.delete(item.listingId);
    }
    for (const listingId of before.keys()) {
      pending.set(listingId, 0);
      changed = true;
    }
    if (changed) queue = queue.then(flush).catch(() => undefined);
  });
  const stopAuth = useAuthStore.subscribe((state, previous) => {
    if (state.user?.id !== previous.user?.id) pending.clear();
    if (state.user?.id !== previous.user?.id || state.role !== previous.role) syncInBackground();
  });
  const stopHydration = useCartStore.persist.onFinishHydration(syncInBackground);
  syncInBackground();
  return () => {
    stopCart();
    stopAuth();
    stopHydration();
  };
}
