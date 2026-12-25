// React Query setup: the client, retry rules, offline cache on disk and network detection.
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, onlineManager, QueryClient, type Query } from '@tanstack/react-query';
import type { PersistQueryClientProviderProps } from '@tanstack/react-query-persist-client';
import { AppState, type AppStateStatus } from 'react-native';
import { ENV } from '../config/env';
import { i18n } from '../config/i18n';
import { isApiError } from '../services/api/errors';
import { useAuthStore } from '../state/authStore';
import { useLanguageStore } from '../state/languageStore';
import { useNetworkStore } from '../state/networkStore';
import { forgetRememberedProfile } from '../state/rememberedProfile';
import { logger } from '../utils/logger';
import { shownLanguage } from './useLanguage';

const HOUR = 60 * 60 * 1000;

/** An error that repeating cannot fix. `apiFetch` already retried the network/5xx cases for GETs. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (!isApiError(error)) return failureCount < 1;
  if (error.kind === 'server') return failureCount < 1;
  return false;
}

// Creates the React Query client with the app's default cache and retry settings.
function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30 * 1000,
        // Kept as long as the persisted cache (below) so a restored entry is not garbage collected on restore.
        gcTime: 24 * HOUR,
        retry: shouldRetry,
      },
      // A failed write is shown to the user, never retried behind their back (a lost response could double-post).
      mutations: { retry: false },
    },
  });
}

// The one React Query client the whole app shares.
export const queryClient = createQueryClient();

/**
 * Only public marketplace reads and the dealer's own inventory are written to disk. Orders, messages, profiles and
 * anything else personal stay in memory, so a lost or shared phone never exposes them.
 *
 * 'inventory' is the dealer's private stock data (BR-03/04: dealer-only). The maintainer decided (2026-10-11) that it
 * is kept on the device for 24 hours so the inventory system opens offline; in exchange the whole persisted cache is
 * wiped on sign-out and whenever a different user's session starts (`connectQueryManagers` below).
 */
const PERSISTED_ROOTS = new Set<unknown>(['marketplace', 'inventory']);

// True when a query should be saved to disk: only successful public or inventory reads.
export function shouldPersist(query: Query): boolean {
  return query.state.status === 'success' && PERSISTED_ROOTS.has(query.queryKey[0]);
}

const diskPersister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'zl-query-cache' });

// Bump to drop every persisted cache after a change in what the API returns.
const CACHE_VERSION = 'v1';

/** The buster the cache is written and read under: the version and the language shown (D21). The API answers in the
 * request's language (`Accept-Language`), so a cache written in English must never be restored into an Urdu session, or
 * the other way round. */
export function cacheBuster(language = shownLanguage()): string {
  return `${CACHE_VERSION}-${language}`;
}

/** How long a cold start waits for the saved language before restoring the cache with whatever the store holds. */
const LANGUAGE_WAIT_MS = 2000;

// Resolves once the language choice has been read from the device (or after LANGUAGE_WAIT_MS, so a storage failure
// cannot keep the cache from ever restoring).
function languageRead(): Promise<void> {
  if (useLanguageStore.persist.hasHydrated()) return Promise.resolve();
  return new Promise(resolve => {
    const timer = setTimeout(done, LANGUAGE_WAIT_MS);
    const unsubscribe = useLanguageStore.persist.onFinishHydration(done);
    function done() {
      clearTimeout(timer);
      unsubscribe();
      resolve();
    }
  });
}

/** The disk persister, keyed by language. It writes the language-specific buster (cacheBuster) itself and checks it on
 * restore, after the language choice has been read from the device: the library reads its own `buster` option when the
 * provider mounts, which at a cold start is before that. A match is handed on under the plain version the library
 * expects. */
const persister: typeof diskPersister = {
  persistClient: client => diskPersister.persistClient({ ...client, buster: cacheBuster() }),
  restoreClient: async () => {
    await languageRead();
    const restored = await diskPersister.restoreClient();
    // Written in the other language (or by an older build): the restore must not take it.
    if (!restored) return undefined;
    if (restored.buster !== cacheBuster()) {
      await diskPersister.removeClient();
      return undefined;
    }
    return { ...restored, buster: CACHE_VERSION };
  },
  removeClient: () => diskPersister.removeClient(),
};

/** The id of the user whose data the persisted cache holds; it outlives the session so a cold start can compare. */
const CACHE_OWNER_KEY = 'zl-query-cache-owner';

/**
 * Drops every cached query, in memory and on disk, forgets whose data it was, and forgets the profile remembered for
 * an offline start (`frontend/state/rememberedProfile.ts`) under the same rules, so a remembered approved dealer never
 * outlives a sign-out or an account switch. `keepUserId` is the account starting now, whose own record is kept.
 */
async function wipeCache(keepUserId?: string): Promise<void> {
  queryClient.clear();
  await persister.removeClient();
  await AsyncStorage.removeItem(CACHE_OWNER_KEY);
  await forgetRememberedProfile(keepUserId);
}

/**
 * A session has started (sign-in or a restored session at launch). In-memory comparison alone misses the cold start:
 * the previous user may have signed out or expired while the app was closed, so the disk cache restored at launch can
 * still hold their inventory. The stored owner id catches that case.
 *
 * A cache with no owner is a guest's (or one already wiped), and its persisted reads are dropped too: a guest's reads
 * were made in the guest's language, so an Urdu category name restored into an admin's English session could be saved
 * back as the English name (the C3 verification). Only the persisted roots go, from memory and disk; whatever the new
 * session has already read for itself stays. A cache this same account wrote survives, which keeps the dealer's offline
 * inventory.
 */
async function claimCache(userId: string): Promise<void> {
  const owner = await AsyncStorage.getItem(CACHE_OWNER_KEY);
  if (owner === null) {
    queryClient.removeQueries({ predicate: query => PERSISTED_ROOTS.has(query.queryKey[0]) });
    await persister.removeClient();
  } else if (owner !== userId) {
    await wipeCache(userId);
  }
  await AsyncStorage.setItem(CACHE_OWNER_KEY, userId);
}

// Logs a failure to clear the saved cache without crashing.
function reportWipeFailure(err: unknown): void {
  logger.warn('queryClient: could not wipe the persisted cache', err);
}

// Settings for saving the query cache to the device (storage, max age, version).
export const persistOptions: PersistQueryClientProviderProps['persistOptions'] = {
  persister,
  maxAge: 24 * HOUR,
  // The persister above writes and checks the language-specific buster (cacheBuster) itself.
  buster: CACHE_VERSION,
  dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
};

/** NetInfo reports `null` for what it has not worked out yet, which counts as online. */
function isOnline(state: { isConnected: boolean | null; isInternetReachable: boolean | null }): boolean {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

const PROBE_TIMEOUT_MS = 5000;
/** While the app believes it is offline it looks again this often, so it recovers without waiting for a network event. */
const OFFLINE_RETRY_MS = 15000;

/**
 * Whether the app can reach its backend, by asking it: Supabase Auth's health check, about 1 KB. Any answer below 500
 * means the network carried the request there and back.
 */
export async function canReachBackend(): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(`${ENV.supabaseUrl}/auth/v1/health`, {
      headers: { apikey: ENV.supabaseAnonKey },
      signal: controller.signal,
    });
    return response.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Connects React Query to the device: it pauses fetching offline and refetches on reconnect and on app resume. */
export function connectQueryManagers(): () => void {
  // NetInfo's "online" is trusted, its "offline" is checked. On a Xiaomi phone on mobile data (2026-11-20) NetInfo
  // reported the app offline, natively and with its own probe, while the network was validated and the app's requests
  // to Supabase and the API succeeded: the app sat behind the offline banner and fetched nothing. So an "offline" from
  // NetInfo is confirmed by reaching the backend before the app stops fetching, and re-checked until it clears.
  let retry: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  // Marks the app online or offline for React Query and the offline banner.
  const apply = (online: boolean) => {
    onlineManager.setOnline(online);
    // The offline banner follows the same answer: airplane mode shows it once the check fails, and it clears as soon
    // as the backend answers, before any screen's request has to succeed to say so.
    useNetworkStore.getState().setOffline(!online);
  };
  // Checks the backend is reachable; if not, stays offline and checks again later.
  const confirm = () => {
    if (retry) clearTimeout(retry);
    retry = null;
    canReachBackend().then(reachable => {
      if (disposed) return;
      apply(reachable);
      if (!reachable) retry = setTimeout(confirm, OFFLINE_RETRY_MS);
    });
  };
  const unsubscribeNetInfo = NetInfo.addEventListener(state => {
    if (isOnline(state)) {
      if (retry) clearTimeout(retry);
      retry = null;
      apply(true);
    } else {
      confirm();
    }
  });
  const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
    focusManager.setFocused(status === 'active');
    if (status === 'active' && !onlineManager.isOnline()) confirm();
  });

  // Another account must never see the previous one's cached data, whichever way the session ended
  // (sign out, expiry, suspension). The persisted part now includes the dealer's inventory (BR-03/04), so the disk
  // copy is wiped with the memory one.
  const unsubscribeAuth = useAuthStore.subscribe((state, previous) => {
    if (previous.user && state.user?.id !== previous.user.id) {
      wipeCache(state.user?.id)
        .then(() => (state.user ? claimCache(state.user.id) : undefined))
        .catch(reportWipeFailure);
      return;
    }
    if (!previous.user && state.user) {
      claimCache(state.user.id).catch(reportWipeFailure);
      return;
    }
    // Launch found no session: whoever owned the restored cache is signed out, so their data goes too.
    if (previous.status === 'loading' && state.status === 'unauthenticated') {
      wipeCache().catch(reportWipeFailure);
    }
  });

  // D21: the API answers in the language of the request, so data read in the other language is fetched again (it stays
  // on screen meanwhile, and offline it simply stays). A change of direction also restarts the app, which starts over.
  let language = i18n.language;
  const onLanguageChanged = (next: string) => {
    if (next === language) return;
    language = next;
    queryClient
      .invalidateQueries()
      .catch((err: unknown) => logger.warn('queryClient: refetching after a language change failed', err));
  };
  i18n.on('languageChanged', onLanguageChanged);

  return () => {
    disposed = true;
    if (retry) clearTimeout(retry);
    i18n.off('languageChanged', onLanguageChanged);
    subscription.remove();
    unsubscribeNetInfo();
    unsubscribeAuth();
  };
}
