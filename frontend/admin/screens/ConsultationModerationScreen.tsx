// Admin: list of consultations to moderate, filtered by status.
import { useFocusEffect } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stethoscope } from 'lucide-react-native';
import { Chip, ChipRow, ListRow, ScreenState, StatusBadge } from '../../common/components';
import { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import { useTheme, type Theme } from '../../theme';
import { useAdminConsultations } from '../hooks/admin';
import type { ConsultationStatus } from '../types/consultations';
import { statusMeta } from '../../common/constants/status';
import { useAdminText } from '../i18n/translations';

type Filter = ConsultationStatus | 'all';

// The status words are the shared vocabulary's (statusMeta), the same as each row's badge.
const FILTERS: Filter[] = ['all', 'requested', 'accepted', 'in_progress', 'resolved', 'closed', 'cancelled'];

// The same week the Overview's "Stale consultations" queue counts (admin_queue_counts).
const STALE_DAYS = 7;

const OPENED = new Intl.DateTimeFormat('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Every consultation on the platform (SRDS §14), filtered on the server by status and by age. The admin opens one to
 * close or cancel it; the list itself changes nothing.
 */
export function ConsultationModerationScreen({ navigation, route }: AdminScreenProps<typeof ADMIN_HOME_ROUTES.ConsultationModeration>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const filterOptions = FILTERS.map(value => ({
    value,
    label: value === 'all' ? t('consultations.all') : statusMeta('consultation', value).label,
  }));
  const staleRequested = route.params?.stale ?? false;
  const [filter, setFilter] = useState<Filter>('all');
  const [staleOnly, setStaleOnly] = useState(staleRequested);
  const query = useAdminConsultations(filter === 'all' ? undefined : filter, staleOnly ? STALE_DAYS : undefined);
  const { refetch } = query;

  // The Overview's tile can open this screen again with `stale`; the toggle follows it (adjusted during render, not in
  // an effect, so the list never draws once with the old filter).
  const [seenStale, setSeenStale] = useState(staleRequested);
  if (staleRequested !== seenStale) {
    setSeenStale(staleRequested);
    if (staleRequested) setStaleOnly(true);
  }

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <ChipRow options={filterOptions} value={filter} onChange={setFilter} />
      </View>
      <View style={styles.toggle}>
        <Chip label={t('consultations.olderThan', { count: STALE_DAYS })} selected={staleOnly} onPress={() => setStaleOnly(value => !value)} />
      </View>
      <ScreenState
        query={query}
        errorTitle={t('consultations.failed')}
        empty={{
          title: t('consultations.emptyTitle'),
          description: staleOnly ? t('consultations.emptyStale', { count: STALE_DAYS }) : t('consultations.emptyHint'),
          icon: Stethoscope,
        }}
      >
        {data => (
          <FlashList
            data={data}
            keyExtractor={item => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <ListRow
                title={item.subject}
                meta={t('consultations.rowMeta', {
                  farmer: item.user?.full_name || t('consultations.unknownFarmer'),
                  expert: item.expert?.full_name || t('consultations.noExpert'),
                  opened: OPENED.format(new Date(item.created_at)),
                })}
                status={<StatusBadge kind="consultation" status={item.status} size="sm" />}
                onPress={() => navigation.navigate(ADMIN_HOME_ROUTES.ConsultationModerationDetail, { consultationId: item.id })}
              />
            )}
          />
        )}
      </ScreenState>
    </View>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.surface, paddingTop: space[3] },
    filters: { paddingHorizontal: space[4] },
    toggle: { flexDirection: 'row', paddingHorizontal: space[4], paddingTop: space[2] },
    list: { paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[4] },
  });
}
