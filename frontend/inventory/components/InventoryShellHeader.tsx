// Inventory: app bar of the inventory system (business name, location switcher, exit).
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Check, ChevronDown, LogOut, MapPin, TriangleAlert } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ListGroup, Sheet, TopAppBar } from '../../common/components';
import { type Accent, type Theme, useRoleAccent, useTheme } from '../../theme';
import { useBusinessName } from '../hooks/business';
import { useStockAlerts } from '../hooks/inventory';
import { ALL_LOCATIONS, useSelectedLocation } from '../hooks/location';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryStackParamList } from '../types/navigation';
import { useExitInventory } from './InventoryExit';
import { SpokenRow } from './SpokenRow';

/**
 * The app bar of each inventory tab's first screen (SRDS §16): the system's band, the warehouse mark beside the dealer's
 * business name (D20: no "Inventory system" line), the location switcher, the alert centre and the way back to ZaraiLink.
 * Inner screens use the stack's inventory app bar.
 */
export function InventoryShellHeader() {
  const t = useInventoryText();
  const theme = useTheme();
  const accent = useRoleAccent();
  const styles = useMemo(() => makeStyles(theme, accent), [theme, accent]);
  const navigation = useNavigation<NavigationProp<InventoryStackParamList>>();
  const exit = useExitInventory();
  const businessName = useBusinessName();
  const { location, scopeId, locations, isPending, select } = useSelectedLocation();
  const { data: alerts = [] } = useStockAlerts(true, scopeId);
  // Products needing attention, however many places each is low at.
  const attention = new Set(alerts.map(alert => alert.product_id)).size;
  // A new dealer has no location until they add one; the switcher then says so and opens the form.
  const noLocation = locations.length === 0 && !isPending;
  const name =
    location?.name ??
    t(locations.length > 0 ? 'shellHeader.allPlaces' : noLocation ? 'shellHeader.addLocation' : 'shellHeader.loadingLocations');
  const [choosing, setChoosing] = useState(false);
  // One place leaves nothing to switch between (D30); none still offers to add the first.
  const showSwitcher = locations.length !== 1;

  return (
    <View>
      <TopAppBar
        title={businessName}
        variant="inventory"
        actions={[
          {
            icon: TriangleAlert,
            label: t('shellHeader.stockAlerts'),
            onPress: () => navigation.navigate(INVENTORY_ROUTES.Alerts),
            count: attention,
            countLabel: count => t('shellHeader.attention', { count }),
          },
          { icon: LogOut, label: t('shared.backToZaraiLink'), onPress: exit },
        ]}
      />
      {showSwitcher ? (
      <Pressable
        style={styles.switcher}
        onPress={() => (noLocation ? navigation.navigate(INVENTORY_ROUTES.LocationForm, {}) : setChoosing(true))}
        disabled={!noLocation && locations.length === 0}
        accessibilityRole="button"
        accessibilityLabel={locations.length > 0 ? t('shellHeader.changeLocation', { name }) : name}
        accessibilityState={{ disabled: !noLocation && locations.length === 0 }}
      >
        <MapPin color={accent.ink} size={theme.size.iconSm} />
        <Text style={styles.switcherText} numberOfLines={1}>
          {name}
        </Text>
        <ChevronDown color={theme.colors.ink2} size={theme.size.iconSm} />
      </Pressable>
      ) : null}
      <Sheet visible={choosing} onClose={() => setChoosing(false)} title={t('shellHeader.sheetTitle')}>
        <ListGroup>
          <SpokenRow
            label={t('shellHeader.allPlaces')}
            selected={!location}
            title={t('shellHeader.allPlaces')}
            trailing={location ? undefined : <Check color={accent.ink} size={theme.size.iconMd} />}
            onPress={() => {
              select(ALL_LOCATIONS);
              setChoosing(false);
            }}
          />
          {locations.map(item => (
            // The chosen location is read as selected, not only marked with a check (A8).
            <SpokenRow
              key={item.id}
              label={[item.name, t(`locationKind.${item.kind}`), item.is_default ? t('shellHeader.defaultSpoken') : null]
                .filter(Boolean)
                .join(', ')}
              selected={item.id === location?.id}
              title={item.name}
              meta={
                item.is_default
                  ? t('shellHeader.kindDefault', { kind: t(`locationKind.${item.kind}`) })
                  : t(`locationKind.${item.kind}`)
              }
              trailing={item.id === location?.id ? <Check color={accent.ink} size={theme.size.iconMd} /> : undefined}
              onPress={() => {
                select(item.id);
                setChoosing(false);
              }}
            />
          ))}
        </ListGroup>
      </Sheet>
    </View>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, space, size, borders, typography }: Theme, accent: Accent) {
  return StyleSheet.create({
    switcher: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[2],
      minHeight: size.touchMin,
      paddingHorizontal: space[4],
      backgroundColor: accent.soft,
      borderBottomWidth: borders.hairline,
      borderBottomColor: colors.line,
    },
    switcherText: { ...typography.label, color: colors.ink, flexShrink: 1 },
  });
}
