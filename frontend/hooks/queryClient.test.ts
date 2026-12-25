import AsyncStorage from '@react-native-async-storage/async-storage';
import { dehydrate, type QueryClient } from '@tanstack/react-query';
import { ApiError } from '../services/api/errors';
import { useAuthStore } from '../state/authStore';
import { recallProfile, rememberProfile } from '../state/rememberedProfile';
import { createTestQueryClient } from '../testUtils/renderWithProviders';
import { waitFor } from '@testing-library/react-native';
import { queryKeys } from './keys';
import { useLanguageStore } from '../state/languageStore';
import { cacheBuster, connectQueryManagers, persistOptions, queryClient, shouldPersist, shouldRetry } from './queryClient';

// D21: the Urdu preview flag on, so the chosen language is the one shown.
jest.mock('../config/env', () => ({ ENV: { ...jest.requireActual('../config/env').ENV, urduPreview: true } }));

const apiError = (kind: ApiError['kind']) => new ApiError({ status: 500, code: 'unknown', kind, message: 'm' });

// Query gc timers would otherwise keep the Jest worker alive after the last test.
afterEach(() => queryClient.clear());

describe('shouldRetry', () => {
  it('never repeats a request that repeating cannot fix', () => {
    for (const kind of ['auth', 'forbidden', 'validation', 'notFound', 'conflict', 'rateLimited'] as const) {
      expect(shouldRetry(0, apiError(kind))).toBe(false);
    }
  });

  it('leaves network failures to the client (already retried) and to the offline pause', () => {
    expect(shouldRetry(0, apiError('network'))).toBe(false);
    expect(shouldRetry(0, apiError('timeout'))).toBe(false);
  });

  it('retries a server error once, and an unknown failure once', () => {
    expect(shouldRetry(0, apiError('server'))).toBe(true);
    expect(shouldRetry(1, apiError('server'))).toBe(false);
    expect(shouldRetry(0, new Error('boom'))).toBe(true);
    expect(shouldRetry(1, new Error('boom'))).toBe(false);
  });
});

describe('the persisted cache', () => {
  async function seeded() {
    const client = createTestQueryClient();
    await client.prefetchQuery({ queryKey: queryKeys.marketplace.categories(), queryFn: async () => ['seeds'] });
    await client.prefetchQuery({ queryKey: queryKeys.orders.list('buyer'), queryFn: async () => [{ id: 'order-1' }] });
    await client.prefetchQuery({ queryKey: queryKeys.marketplace.crops(), queryFn: async () => Promise.reject(new Error('x')) });
    return client;
  }

  const clients: QueryClient[] = [];
  afterEach(() => clients.forEach(client => client.clear()));

  it('writes public marketplace reads to disk and nothing personal', async () => {
    const client = await seeded();
    clients.push(client);
    const state = dehydrate(client, { shouldDehydrateQuery: shouldPersist });
    const keys = state.queries.map(query => query.queryKey);
    expect(keys).toEqual([queryKeys.marketplace.categories()]);
    expect(JSON.stringify(state)).not.toContain('order-1');
  });

  it('never writes a failed query', async () => {
    const client = await seeded();
    clients.push(client);
    const failed = client.getQueryCache().find({ queryKey: queryKeys.marketplace.crops() });
    expect(failed && shouldPersist(failed)).toBe(false);
  });
});

// D21: the API answers in the request's language, so the persisted cache is written and read per language.
describe('the cache buster', () => {
  const persister = persistOptions.persister;
  const client = { timestamp: Date.now(), buster: 'v1', clientState: { mutations: [], queries: [] } };

  beforeEach(() => AsyncStorage.clear());
  afterEach(() => useLanguageStore.setState({ language: 'en' }));

  it('changes with the language shown', () => {
    useLanguageStore.setState({ language: 'en' });
    const english = cacheBuster();
    useLanguageStore.setState({ language: 'ur' });
    expect(cacheBuster()).not.toBe(english);
    expect(cacheBuster()).toContain('ur');
  });

  it('restores a cache only in the language it was written in, and drops one written in the other', async () => {
    useLanguageStore.setState({ language: 'en' });
    await persister.persistClient(client);
    await waitFor(async () => expect(await AsyncStorage.getItem('zl-query-cache')).not.toBeNull(), { timeout: 3000 });
    expect(await persister.restoreClient()).toMatchObject({ buster: persistOptions.buster });

    useLanguageStore.setState({ language: 'ur' });
    expect(await persister.restoreClient()).toBeUndefined();
    expect(await AsyncStorage.getItem('zl-query-cache')).toBeNull();
  });
});

// C3 verification: a guest's persisted reads (made in the guest's language) never reach the account that signs in next.
describe('a guest cache at sign-in', () => {
  beforeEach(() => AsyncStorage.clear());

  it('is dropped from memory and disk when an admin signs in on the same phone', async () => {
    await AsyncStorage.setItem('zl-query-cache', JSON.stringify({ buster: 'v1-ur', timestamp: Date.now(), clientState: { queries: [], mutations: [] } }));
    await queryClient.prefetchQuery({ queryKey: queryKeys.marketplace.categories(), queryFn: async () => [{ name: 'بیج' }] });
    const disconnect = connectQueryManagers();

    useAuthStore.setState({ user: { id: 'admin-1' } as never });
    await waitFor(async () => expect(await AsyncStorage.getItem('zl-query-cache-owner')).toBe('admin-1'));
    expect(await AsyncStorage.getItem('zl-query-cache')).toBeNull();
    expect(queryClient.getQueryData(queryKeys.marketplace.categories())).toBeUndefined();
    useAuthStore.setState({ user: null });
    // The sign-out wipe runs in the background; let it finish so it cannot clear the next test's cache.
    await waitFor(async () => expect(await AsyncStorage.getItem('zl-query-cache-owner')).toBeNull());
    disconnect();
  });

  it('keeps the cache an account wrote itself, so a dealer still opens the inventory offline', async () => {
    await AsyncStorage.setItem('zl-query-cache-owner', 'dealer-1');
    await AsyncStorage.setItem('zl-query-cache', 'kept');
    const disconnect = connectQueryManagers();

    useAuthStore.setState({ user: { id: 'dealer-1' } as never });
    await waitFor(async () => expect(await AsyncStorage.getItem('zl-query-cache-owner')).toBe('dealer-1'));
    expect(await AsyncStorage.getItem('zl-query-cache')).toBe('kept');
    useAuthStore.setState({ user: null });
    // The sign-out wipe runs in the background; let it finish so it cannot clear the next test's cache.
    await waitFor(async () => expect(await AsyncStorage.getItem('zl-query-cache-owner')).toBeNull());
    disconnect();
  });
});

describe('sign-out', () => {
  it('empties the cache whichever way the session ends, so the next account sees nothing of the last', async () => {
    const disconnect = connectQueryManagers();
    useAuthStore.setState({ user: { id: 'user-a' } as never });
    await queryClient.prefetchQuery({ queryKey: queryKeys.orders.list('buyer'), queryFn: async () => [{ id: 'order-1' }] });
    expect(queryClient.getQueryData(queryKeys.orders.list('buyer'))).toBeDefined();

    useAuthStore.setState({ user: null });
    expect(queryClient.getQueryData(queryKeys.orders.list('buyer'))).toBeUndefined();
    disconnect();
  });

  it('also empties it when a different account signs in without a sign-out in between', async () => {
    const disconnect = connectQueryManagers();
    useAuthStore.setState({ user: { id: 'user-a' } as never });
    await queryClient.prefetchQuery({ queryKey: queryKeys.orders.list('buyer'), queryFn: async () => [{ id: 'order-1' }] });
    useAuthStore.setState({ user: { id: 'user-b' } as never });
    expect(queryClient.getQueryData(queryKeys.orders.list('buyer'))).toBeUndefined();
    disconnect();
    useAuthStore.setState({ user: null });
  });
});

// B4 verification, F1: the profile remembered for an offline start follows the persisted cache's rules, so a remembered
// approved dealer never outlives a sign-out or an account switch.
describe('the remembered profile', () => {
  const dealer = (id: string) => ({ id, role: 'dealer', account_status: 'approved', is_suspended: false }) as never;

  beforeEach(() => AsyncStorage.clear());

  it('is forgotten when the session ends', async () => {
    const disconnect = connectQueryManagers();
    useAuthStore.setState({ user: { id: 'user-a' } as never });
    await rememberProfile(dealer('user-a'));

    useAuthStore.setState({ user: null });
    await waitFor(async () => expect(await AsyncStorage.getItem('zl-remembered-profile')).toBeNull());
    disconnect();
  });

  it('is forgotten when another account signs in without a sign-out in between', async () => {
    const disconnect = connectQueryManagers();
    useAuthStore.setState({ user: { id: 'user-a' } as never });
    await rememberProfile(dealer('user-a'));

    useAuthStore.setState({ user: { id: 'user-b' } as never });
    await waitFor(async () => expect(await AsyncStorage.getItem('zl-remembered-profile')).toBeNull());
    expect(await recallProfile('user-a')).toBeNull();
    disconnect();
    useAuthStore.setState({ user: null });
  });

  it('is forgotten at a cold start that finds a cache owned by someone else', async () => {
    await AsyncStorage.setItem('zl-query-cache-owner', 'user-a');
    await rememberProfile(dealer('user-a'));
    const disconnect = connectQueryManagers();

    useAuthStore.setState({ user: { id: 'user-b' } as never });
    await waitFor(async () => expect(await AsyncStorage.getItem('zl-query-cache-owner')).toBe('user-b'));
    expect(await recallProfile('user-a')).toBeNull();
    disconnect();
    useAuthStore.setState({ user: null });
  });
});
