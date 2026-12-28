// Hook that sets light or dark status bar icons when a screen gains focus.
import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect } from 'react';
import { StatusBar, type StatusBarStyle } from 'react-native';

/**
 * Sets the status bar's icons whenever the screen this runs in comes into focus. Most bars sit on the page (dark icons in
 * the light theme), while the inventory system's earth-brown bar needs light ones. A `<StatusBar>` element is not
 * enough: tabs keep their screens mounted, and the element mounted last wins whichever tab is in front, so a screen
 * under a coloured bar came back with the wrong icons after a visit to another tab. Outside a navigator (the splash, a test) it simply
 * applies once.
 */
export function useStatusBarStyle(style: StatusBarStyle): void {
  const navigation = useContext(NavigationContext);
  useEffect(() => {
    // Applies the requested status bar style.
    const apply = () => StatusBar.setBarStyle(style, true);
    if (!navigation) {
      apply();
      return undefined;
    }
    if (navigation.isFocused()) apply();
    return navigation.addListener('focus', apply);
  }, [navigation, style]);
}
