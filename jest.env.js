// Public app configuration for tests. frontend/config/env.ts validates these at import time and throws
// when one is missing, so they are set before any test file loads. None of these hosts is
// contacted: every network call in a unit test is faked.
process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
process.env.EXPO_PUBLIC_API_BASE_URL = 'http://127.0.0.1:8000';
process.env.EXPO_PUBLIC_APP_ENV = 'test';

// expo-image loads its native view as soon as it is imported, which fails in a test that replaces the `expo` package.
// Tests draw React Native's Image in its place: the same source and style props, and no network or disk cache.
jest.mock('expo-image', () => ({ Image: jest.requireActual('react-native').Image }));
// The date picker looks up its native module on import, and every shared component import reaches it through DateField.
jest.mock('@react-native-community/datetimepicker', () => ({ DateTimePickerAndroid: { open: jest.fn(), dismiss: jest.fn() } }));
