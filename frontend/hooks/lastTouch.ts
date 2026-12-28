// Where the screen was last touched, so a popup can grow out of the control that opened it.
import type { GestureResponderEvent } from 'react-native';

export interface TouchPoint {
  x: number;
  y: number;
}

// Not React state: nothing redraws when it changes; a popup reads it once, as it opens.
let point: TouchPoint | null = null;

/** Set on the app's root view, so every popup knows its origin without each caller passing one. */
export function recordTouch(event: GestureResponderEvent): void {
  point = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
}

export function lastTouch(): TouchPoint | null {
  return point;
}
