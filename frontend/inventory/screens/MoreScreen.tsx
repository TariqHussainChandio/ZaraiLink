// Inventory: More tab with purchases, suppliers, locations, alerts, sync and the exit.
import { CalendarClock, Bell, ChartColumn, ClipboardList, LayoutDashboard, LogOut, MapPin, RefreshCw, Scale, Truck } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Chip, ListGroup, ListRow, ListRowIcon } from '../../common/components';
import { ENV } from '../../config/env';
import { useLanguage } from '../../hooks/useLanguage';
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
  const { chosen, setLanguage } = useLanguage();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Section title={t('more.numbers')}>
        <ListGroup>
          <ListRow
            title={t('more.totals')}
            meta={t('more.totalsMeta')}
            leading={<ListRowIcon icon={LayoutDashboard} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Overview)}
          />
          <ListRow
            title={t('more.reports')}
            meta={t('more.reportsMeta')}
            leading={<ListRowIcon icon={ChartColumn} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Reports)}
          />
        </ListGroup>
      </Section>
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
          <ListRow
            title={t('lots.more')}
            meta={t('lots.moreMeta')}
            leading={<ListRowIcon icon={CalendarClock} />}
            onPress={() => navigation.navigate(INVENTORY_ROUTES.Expiring)}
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
      {/* Each language named in itself, so a dealer finds their own whichever the app is in (D21). */}
      {ENV.urduPreview ? (
        <View style={styles.row}>
          <Chip label="English" selected={chosen === 'en'} onPress={() => setLanguage('en')} />
          <Chip label="اردو" selected={chosen === 'ur'} onPress={() => setLanguage('ur')} />
        </View>
      ) : null}
      <Button label={t('shared.backToZaraiLink')} variant="secondary" icon={LogOut} onPress={exit} />
    </ScrollView>
  );
}
