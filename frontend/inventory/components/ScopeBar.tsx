// Inventory: says which place the figures are of, and picks the unit they are added up in (D30).
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Chip } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { useSelectedLocation } from '../hooks/location';
import { useInventoryText } from '../i18n/translations';

export interface ScopeBarProps {
  /** The dealer's units; chips appear only when there is more than one to choose between. */
  units?: string[];
  unit?: string | null;
  onUnit?: (unit: string) => void;
}

/** A dealer with one place and one unit has nothing to be told or to choose, so nothing is drawn. */
export function ScopeBar({ units = [], unit, onUnit }: ScopeBarProps) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { location, locations } = useSelectedLocation();
  const manyPlaces = locations.length > 1;
  const manyUnits = units.length > 1 && !!onUnit;
  if (!manyPlaces && !manyUnits) return null;
  return (
    <View style={styles.bar}>
      {manyPlaces ? (
        <Text style={styles.place}>{t('scope.showing', { place: location?.name ?? t('shellHeader.allPlaces') })}</Text>
      ) : null}
      {manyUnits ? (
        <>
          <Text style={styles.label}>{t('scope.countIn')}</Text>
          <View style={styles.units}>
            {units.map(item => (
              <Chip key={item} label={item} selected={item === unit} onPress={() => onUnit?.(item)} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    bar: { gap: space[2] },
    place: { ...typography.bodyStrong, color: colors.ink },
    label: { ...typography.label, color: colors.ink2 },
    units: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  });
}
