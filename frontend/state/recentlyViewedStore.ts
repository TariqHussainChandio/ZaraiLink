// The listings last opened on this phone, by account. Only ids are kept, so a price or a sold listing is never stale.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useAuthStore } from './authStore';

const KEPT = 10;

interface RecentlyViewedState {
  /** Newest first. */
  ids: string[];
  /** Whose they are; null for a guest. */
  ownerId: string | null;
  remember: (listingId: string) => void;
}

export const useRecentlyViewedStore = create<RecentlyViewedState>()(
  persist(
    (set, get) => ({
      ids: [],
      ownerId: null,

      // One account never sees what another looked at on the same phone.
      remember: listingId => {
        const userId = useAuthStore.getState().user?.id ?? null;
        const mine = get().ownerId === userId ? get().ids : [];
        set({ ownerId: userId, ids: [listingId, ...mine.filter(id => id !== listingId)].slice(0, KEPT) });
      },
    }),
    { name: 'zarailink-recently-viewed', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);

const NONE: string[] = [];

/** This account's recently viewed listings, newest first. */
export function useRecentlyViewed(): string[] {
  const userId = useAuthStore(state => state.user?.id ?? null);
  return useRecentlyViewedStore(state => (state.ownerId === userId ? state.ids : NONE));
}
