// The last things searched for in the market, kept on this phone and cleared when the account changes.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useAuthStore } from './authStore';

const KEPT = 6;

interface SearchHistoryState {
  /** Newest first. */
  terms: string[];
  /** Whose they are; null for a guest. */
  ownerId: string | null;
  remember: (term: string) => void;
  clear: () => void;
}

export const useSearchHistoryStore = create<SearchHistoryState>()(
  persist(
    (set, get) => ({
      terms: [],
      ownerId: null,

      // One account never sees what another searched for on the same phone.
      remember: term => {
        const trimmed = term.trim();
        if (trimmed.length < 2) return;
        const userId = useAuthStore.getState().user?.id ?? null;
        const mine = get().ownerId === userId ? get().terms : [];
        const rest = mine.filter(other => other.toLowerCase() !== trimmed.toLowerCase());
        set({ ownerId: userId, terms: [trimmed, ...rest].slice(0, KEPT) });
      },

      clear: () => set({ terms: [] }),
    }),
    { name: 'zarailink-searches', storage: createJSONStorage(() => AsyncStorage), version: 1 },
  ),
);

const NONE: string[] = [];

/** This account's recent searches. */
export function useRecentSearches(): string[] {
  const userId = useAuthStore(state => state.user?.id ?? null);
  return useSearchHistoryStore(state => (state.ownerId === userId ? state.terms : NONE));
}
