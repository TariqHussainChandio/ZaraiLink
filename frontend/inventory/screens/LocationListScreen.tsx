// Inventory: list of the dealer's stock locations.
import { FlashList } from '@shopify/flash-list';
import { MapPin, Plus } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { RefreshControl, View } from 'react-native';
import { Badge, Button, EmptyState, ListRow, ListRowIcon, ScreenState } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { makeScreenStyles } from '../components/screenStyles';
import { useLocations } from '../hooks/inventory';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

/** Where the dealer keeps stock (SRDS §17). The default location is the one the marketplace sells from (D8). */
export function LocationListScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.Locations>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const result = useLocations();
  const { data, refetch, isRefetching } = result;

  return (
    <View style={styles.screen}>
      <FlashList
        data={data ?? []}
        keyExtractor={location => location.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <Button label={t('locationList.add')} icon={Plus} onPress={() => navigation.navigate(INVENTORY_ROUTES.LocationForm, {})} />
          </View>
        }
        renderItem={({ item: location }) => (
          <ListRow
            title={location.name}
            meta={[t(`locationKind.${location.kind}`), location.city, location.address].filter(Boolean).join(' · ')}
            leading={<ListRowIcon icon={MapPin} />}
            trailing={
              location.is_default ? (
                <Badge label={t('shared.default')} tone="info" size="sm" />
              ) : location.is_active ? undefined : (
                <Badge label={t('shared.inactive')} size="sm" />
              )
            }
            onPress={() => navigation.navigate(INVENTORY_ROUTES.LocationDetail, { locationId: location.id })}
          />
        )}
        ListEmptyComponent={
          data ? (
            <EmptyState icon={MapPin} title={t('locationList.emptyTitle')} description={t('locationList.emptyDescription')} />
          ) : (
            <ScreenState query={result} errorTitle={t('locationList.error')} />
          )
        }
      />
    </View>
  );
}

// Builds this screen's styles from the theme.
function makeStyles(theme: Theme) {
  return {
    ...makeScreenStyles(theme),
    list: { padding: theme.space[4], paddingBottom: theme.space[12] },
    header: { marginBottom: theme.space[3] },
  };
}
