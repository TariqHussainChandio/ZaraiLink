// Saved delivery addresses (U4). Only what checkout needs; the server keeps them private to their owner.
import { apiFetch } from '../../../services/api/client';
import type { SavedAddress, SavedAddressInput } from '../types/address';

export async function fetchAddresses(): Promise<SavedAddress[]> {
  return apiFetch<SavedAddress[]>('/api/v1/profile/addresses');
}

export async function createAddress(input: SavedAddressInput): Promise<SavedAddress> {
  return apiFetch<SavedAddress>('/api/v1/profile/addresses', { method: 'POST', body: input });
}

export async function updateAddress(id: string, input: SavedAddressInput): Promise<SavedAddress> {
  return apiFetch<SavedAddress>(`/api/v1/profile/addresses/${id}`, { method: 'PUT', body: input });
}

export async function deleteAddress(id: string): Promise<void> {
  await apiFetch(`/api/v1/profile/addresses/${id}`, { method: 'DELETE' });
}
