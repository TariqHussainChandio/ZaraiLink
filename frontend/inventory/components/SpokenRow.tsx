// Inventory: list row that a screen reader reads as one item.
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ListRow, type ListRowProps } from '../../common/components';

export interface SpokenRowProps extends ListRowProps {
  /** Everything the row says, in the order a dealer reads it, status and figure included: TalkBack stops once. */
  label: string;
  /** For a choice in a list (the location switcher): read as selected, and drawn without the chevron, since a press
   * picks the row and opens nothing. */
  selected?: boolean;
}

/**
 * A ListRow that TalkBack reads as one stop (A8 accessibility run). A plain ListRow read its title, meta and every
 * trailing badge or figure as separate fragments, and a pressable one left its status badge out of the button's name.
 * Here the row is one accessible element whose label carries the status and the figure; a pressable row is a single
 * button (with ListRow's chevron, unless it is a choice), a static row a single text. The row's own text stays on screen as
 * it was.
 */
export function SpokenRow({ label, selected, onPress, trailing, ...row }: SpokenRowProps) {
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} accessibilityState={selected === undefined ? undefined : { selected }}>
        <ListRow {...row} trailing={trailing} />
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={({ pressed }) => (pressed ? styles.pressed : undefined)}
    >
      <ListRow {...row} trailing={trailing} chevron={selected === undefined} />
    </Pressable>
  );
}

const styles = StyleSheet.create({ pressed: { opacity: 0.6 } });
