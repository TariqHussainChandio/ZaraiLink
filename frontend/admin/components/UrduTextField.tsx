// Admin: a text field for the Urdu half of a bilingual edit form (D21), right-to-left and in Nastaliq.
import React, { forwardRef, useMemo } from 'react';
import { StyleSheet, type TextInput } from 'react-native';
import { TextField, type TextFieldProps } from '../../common/components';
import { urduTypography } from '../../theme';

/**
 * The Urdu field beside an English one (categories, units, required documents, the disease advice). The admin edits both
 * whatever the console's language, so the field sets its own direction rather than following the layout: Urdu is typed
 * right to left and aligned right, and set in Noto Nastaliq Urdu even on an English console, where the theme's type scale
 * is the board face. The size and line height come from the theme's Urdu scale (urduTypography), so no literal is written here.
 *
 * `textAlign: 'right'` is the physical right on Android's TextInput (ReactTextInputManager maps it to Gravity.RIGHT
 * with no right-to-left swap), so the text sits on the right in an English and an Urdu layout alike; `writingDirection`
 * is the iOS counterpart. Optional by nature: an empty Urdu value is "not translated yet" and falls back to English.
 */
export const UrduTextField = forwardRef<TextInput, TextFieldProps>(({ style, ...props }, ref) => {
  const styles = useMemo(() => makeStyles(), []);
  return <TextField ref={ref} optional {...props} style={[styles.urdu, style]} />;
});

UrduTextField.displayName = 'UrduTextField';

// The Urdu input's type and direction, from the theme's Urdu scale.
function makeStyles() {
  return StyleSheet.create({
    urdu: { ...urduTypography.bodyLg, writingDirection: 'rtl', textAlign: 'right' },
  });
}
