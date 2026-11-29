// Inventory: More tab with purchases, suppliers, locations, alerts, sync and the exit.
import { Bell, ClipboardList, History, LogOut, MapPin, RefreshCw, Scale, Truck } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { ScrollView } from 'react-native';
import { Button, ListGroup, ListRow, ListRowIcon } from '../../common/components';
import { useTheme } from '../../theme';
import { useExitInventory } from '../components/InventoryExit';
import { makeScreenStyles } from '../components/screenStyles';
import { Section } from '../components/Section';
import { useInventoryText } from '../i18n/translations';
import { INVENTORY_ROUTES, type InventoryScreenProps } from '../types/navigation';

/** Everything else in the inventory system: buying, locations, settings, history, and the way back to ZaraiLink. */
export function MoreScreen({ navigation }: InventoryScreenProps<typeof INVENTORY_ROUTES.More>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const exit = useExitInventory();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Section title={t('more.buying')}>
        <ListGroup>
          <ListRow
            title={t('more.purchases')}
            meta={t('more.purchasesMeta')}
            leading={<ListRowIcon icon={ClipboardList} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Purchases)}
          />
          <ListRow
            title={t('more.suppliers')}
            meta={t('more.suppliersMeta')}
            leading={<ListRowIcon icon={Truck} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Suppliers)}
          />
        </ListGroup>
      </Section>
      <Section title={t('more.setup')}>
        <ListGroup>
          <ListRow
            title={t('more.locations')}
            meta={t('more.locationsMeta')}
            leading={<ListRowIcon icon={MapPin} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Locations)}
          />
          <ListRow
            title={t('more.alertSettings')}
            meta={t('more.alertSettingsMeta')}
            leading={<ListRowIcon icon={Bell} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.AlertSettings)}
          />
        </ListGroup>
      </Section>
      <Section title={t('more.history')}>
        <ListGroup>
          <ListRow
            title={t('more.activity')}
            meta={t('more.activityMeta')}
            leading={<ListRowIcon icon={History} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Movements)}
          />
          <ListRow
            title={t('more.sync')}
            meta={t('more.syncMeta')}
            leading={<ListRowIcon icon={RefreshCw} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.SyncLog)}
          />
          <ListRow
            title={t('more.reconciliation')}
            meta={t('more.reconciliationMeta')}
            leading={<ListRowIcon icon={Scale} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Reconciliation)}
          />
        </ListGroup>
      </Section>
      <Button label={t('shared.backToZaraiLink')} variant="secondary" icon={LogOut} onPress={exit} />
    </ScrollView>
  );
}
