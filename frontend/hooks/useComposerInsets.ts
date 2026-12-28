// Hook giving bottom and keyboard offsets for screens with a bottom composer.
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';
import { createContext, useContext } from 'react';
import { useTheme } from '../theme';
import { useInsets } from './useInsets';

/** Set around a tab navigator that draws no tab bar (the guest's and the admin's): React Navigation still reports a tab
 * bar height there, but nothing on screen clears the gesture area. */
export const NoTabBarContext = createContext(false);

/** Insets for a screen with a control fixed to its bottom edge, such as a chat composer.
 *
 * `bottom`: inside a tab, the tab bar already clears the phone's gesture area. Farmers' and buyers' Messages open full
 * screen over the tabs (A2 shells), with no tab bar, so there the composer clears it itself; without this it sat under
 * the Android gesture handle.
 * `keyboardOffset`: where the screen starts below the window's top (the status bar and the app bar), for a
 * KeyboardAvoidingView. */
export function useComposerInsets(): { bottom: number; keyboardOffset: number } {
  const tabBarHeight = useContext(BottomTabBarHeightContext);
  const noTabBar = useContext(NoTabBarContext);
  const insets = useInsets();
  const theme = useTheme();
  return {
    bottom: tabBarHeight === undefined || noTabBar ? insets.bottom : 0,
    keyboardOffset: insets.top + theme.size.appBar,
  };
}
