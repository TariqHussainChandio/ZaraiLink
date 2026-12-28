// Cart API calls: the signed-in buyer's cart kept on the server (D28).
import { apiFetch } from '../../../services/api/client';
import type { CartLine } from '../types/cart';

export async function fetchCart(): Promise<CartLine[]> {
  return apiFetch('/api/v1/cart');
}

export async function putCartLine(listingId: string, quantity: number, acceptPrice = false): Promise<void> {
  await apiFetch(`/api/v1/cart/${listingId}`, { method: 'PUT', body: { quantity, accept_price: acceptPrice } });
}

export async function deleteCartLine(listingId: string): Promise<void> {
  await apiFetch(`/api/v1/cart/${listingId}`, { method: 'DELETE' });
}

export async function mergeCart(items: { listing_id: string; quantity: number }[]): Promise<CartLine[]> {
  return apiFetch('/api/v1/cart/merge', { method: 'POST', body: { items } });
}
