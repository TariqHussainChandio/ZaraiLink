// A small bounce when a count goes up, so adding to the cart is noticed (U4). Off when the phone asks for less motion.
import React, { useEffect, useRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../theme';

export function PopOnRise({ value, style, children }: { value: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const { motion } = useTheme();
  const scale = useSharedValue(1);
  // What was last shown, so a screen that opens with items already in the cart does not bounce.
  const previous = useRef(value);

  useEffect(() => {
    if (value > previous.current) {
      const step = { duration: motion.duration.fast, reduceMotion: ReduceMotion.System };
      scale.set(withSequence(withTiming(motion.popScale, step), withTiming(1, step)));
    }
    previous.current = value;
  }, [value, scale, motion]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
