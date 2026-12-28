import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';
import { createTestQueryClient } from '../../testUtils/renderWithProviders';
import { fetchLocations } from '../services/inventoryService';
import { godown, location, signInApprovedDealer } from '../testUtils/fixtures';
import { useSelectedLocation } from './location';

jest.mock('../services/inventoryService', () => ({ fetchLocations: jest.fn() }));

const mockFetchLocations = fetchLocations as jest.Mock;

let client = createTestQueryClient();

// One client per test, kept across re-renders, as the app keeps one.
function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(async () => {
  client = createTestQueryClient();
  mockFetchLocations.mockReset();
  await signInApprovedDealer('dealer-a');
});

describe('useSelectedLocation', () => {
  it('shows every place until one is chosen, offers only open ones, and starts entries at the default', async () => {
    mockFetchLocations.mockResolvedValue([godown(), location(), godown({ id: 'loc-old', name: 'Old', is_active: false })]);
    const { result } = await renderHook(() => useSelectedLocation(), { wrapper });
    await waitFor(() => expect(result.current.workLocation?.id).toBe('loc-shop'));
    expect(result.current.location).toBeNull();
    expect(result.current.scopeId).toBeUndefined();
    expect(result.current.locations.map(item => item.id)).toEqual(['loc-godown', 'loc-shop']);
  });

  it('has nothing to choose with a single place', async () => {
    mockFetchLocations.mockResolvedValue([location()]);
    const { result } = await renderHook(() => useSelectedLocation(), { wrapper });
    await waitFor(() => expect(result.current.location?.id).toBe('loc-shop'));
    expect(result.current.scopeId).toBeUndefined();
  });

  it('keeps the dealer’s choice, and another account on the phone does not inherit it', async () => {
    mockFetchLocations.mockResolvedValue([location(), godown()]);
    const { result } = await renderHook(() => useSelectedLocation(), { wrapper });
    await waitFor(() => expect(result.current.locations).toHaveLength(2));
    await act(async () => result.current.select('loc-godown'));
    expect(result.current.scopeId).toBe('loc-godown');

    await signInApprovedDealer('dealer-b');
    await waitFor(() => expect(result.current.scopeId).toBeUndefined());
  });

  it('shows every place again when the chosen one was removed', async () => {
    mockFetchLocations.mockResolvedValue([location(), godown()]);
    const { result, rerender } = await renderHook(() => useSelectedLocation(), { wrapper });
    await waitFor(() => expect(result.current.locations).toHaveLength(2));
    await act(async () => result.current.select('loc-gone'));
    await rerender({});
    expect(result.current.location).toBeNull();
    expect(result.current.workLocation?.id).toBe('loc-shop');
  });
});
