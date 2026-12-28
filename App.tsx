// The app's root component: sets up providers, auth, cache and navigation.
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import React, { useEffect } from 'react';
import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary, OfflineFrame, SnackbarProvider } from './frontend/common/components';
import { recordTouch } from './frontend/hooks/lastTouch';
import { connectQueryManagers, persistOptions, queryClient } from './frontend/hooks/queryClient';
import { registerProfileLanguageSaver } from './frontend/common/profile';
import { connectLanguageToProfile, useApplyLanguage } from './frontend/hooks/useLanguage';
import { linking } from './frontend/navigation/linking';
import { RootNavigator } from './frontend/navigation/stacks/RootNavigator';
import { configureGeneratedClient } from './frontend/services/api/client';
import { useAuthStore } from './frontend/state/authStore';
import { connectCartSync } from './frontend/common/orders';
import { connectCartToAuth } from './frontend/state/cartStore';
import { connectCheckoutIntentToAuth } from './frontend/state/checkoutIntentStore';
import { connectMarketplaceToAuth } from './frontend/state/marketplaceStore';
import {
  darkColors,
  lightColors,
  ThemeProvider,
  useIsDarkMode,
} from './frontend/theme';

// P7: the generated API client (frontend/services/api/generated) shares the app's request pipeline: session token, timeouts, retries, ApiError.
configureGeneratedClient();

// React Navigation styles its own native chrome (native-stack headers, the bottom tab bar) from
// this `theme` prop, not from `useTheme()` — screen content and the surrounding navigation
// chrome need to agree on light/dark, so this is built from the same `lightColors`/`darkColors` as
// everything else rather than React Navigation's own unrelated default palette.
function buildNavigationTheme(isDark: boolean) {
  const base = isDark ? DarkTheme : DefaultTheme;
  const palette = isDark ? darkColors : lightColors;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: palette.accent.brand.mark,
      background: palette.ground,
      card: palette.surface,
      text: palette.ink,
      border: palette.line,
    },
  };
}

// Holds the navigation container, status bar, offline banner and the root navigator.
function AppShell() {
  const isDark = useIsDarkMode();

  return (
    <NavigationContainer linking={linking} theme={buildNavigationTheme(isDark)}>
      {/* The bars sit on the page (D29), so the icons follow the app's own light/dark choice, not the phone's. Screens
          under a coloured surface switch them while in front (useStatusBarStyle). */}
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      {/* The offline banner is part of the layout, above the navigator, so it never covers an app bar or Back. */}
      <OfflineFrame>
        <RootNavigator />
      </OfflineFrame>
    </NavigationContainer>
  );
}

// Root component: starts auth and store listeners, then mounts every app-wide provider.
function App() {
  // D21: the chosen language drives the text and the layout direction (one restart when the direction changes).
  useApplyLanguage();
  useEffect(() => {
    const unsubscribe = useAuthStore.getState().initialize();
    const disconnectQueryManagers = connectQueryManagers();
    // The cart is saved on the device; it follows its owner so the next account on the phone starts empty.
    const disconnectCart = connectCartToAuth();
    const disconnectCartSync = connectCartSync();
    // D21: the language follows the person (profiles.preferred_language), and a pick made here is saved to it. The saver
    // is registered first, so a language picked before sign-in reaches the profile when the profile arrives.
    const unregisterLanguageSaver = registerProfileLanguageSaver();
    const disconnectLanguage = connectLanguageToProfile();
    const disconnectFilters = connectMarketplaceToAuth();
    // A guest's "Go to checkout" survives the sign-in that follows, and is forgotten for an account that cannot buy.
    const disconnectCheckoutIntent = connectCheckoutIntentToAuth();
    return () => {
      unsubscribe();
      disconnectQueryManagers();
      disconnectCart();
      disconnectCartSync();
      disconnectLanguage();
      unregisterLanguageSaver();
      disconnectFilters();
      disconnectCheckoutIntent();
    };
  }, []);

  return (
    // Popups grow out of the spot that was tapped; the root view sees every touch.
    <GestureHandlerRootView style={styles.flex} onTouchStart={recordTouch}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={persistOptions}
        >
          <ThemeProvider>
            {/* Inside the theme (its colours) and the safe area (its place above the tab bar), outside the error
                boundary so a message raised just before a crash is not lost with the screen. The one feedback bar
                (D29) sits above navigation, so it can confirm an action on whichever screen is open. */}
            <SnackbarProvider>
              <ErrorBoundary name="root">
                <AppShell />
              </ErrorBoundary>
            </SnackbarProvider>
          </ThemeProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});

export default App;
