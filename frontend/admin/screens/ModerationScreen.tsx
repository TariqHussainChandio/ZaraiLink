// Admin: the moderation hub linking to each moderation queue with its count.
import { Flag, Images, List, Receipt, Star, Stethoscope, Store, Tags, Users } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { ListGroup, ListRow, ListRowIcon, ScreenScaffold } from '../../common/components';
import { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import { type Theme, useTheme } from '../../theme';
import { useAdminQueues } from '../hooks/admin';
import { useAdminText } from '../i18n/translations';

type Queues = NonNullable<ReturnType<typeof useAdminQueues>['data']>;

const DESTINATIONS = [
  // `key` names the row's text under moderation.<key>: its title, its meta and, for a queue, how its count reads.
  { route: ADMIN_HOME_ROUTES.UserManagement, icon: Users, key: 'users' },
  { route: ADMIN_HOME_ROUTES.ListingModeration, icon: Store, key: 'listings' },
  { route: ADMIN_HOME_ROUTES.Reports, icon: Flag, key: 'reports', waiting: (q: Queues) => q.open_reports },
  { route: ADMIN_HOME_ROUTES.Orders, icon: Receipt, key: 'orders', waiting: (q: Queues) => q.disputed_orders },
  {
    route: ADMIN_HOME_ROUTES.ConsultationModeration,
    icon: Stethoscope,
    key: 'consultations',
    waiting: (q: Queues) => q.stale_consultations,
  },
  { route: ADMIN_HOME_ROUTES.ReviewModeration, icon: Star, key: 'reviews' },
  { route: ADMIN_HOME_ROUTES.Categories, icon: Tags, key: 'categories' },
  { route: ADMIN_HOME_ROUTES.Banners, icon: Images, key: 'banners' },
  { route: ADMIN_HOME_ROUTES.ReferenceData, icon: List, key: 'referenceData' },
] as const;

/** The admin's Moderation tab: every moderation screen, one row each, with what is waiting beside the queues (the same
 * server counts as the Overview and the side menu, /admin/queues). */
export function ModerationScreen({ navigation }: AdminScreenProps<'ModerationHub'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const queues = useAdminQueues();
  return (
    <ScreenScaffold onRefresh={() => queues.refetch()} refreshing={queues.isRefetching}>
      <ListGroup>
        {DESTINATIONS.map(d => {
          const waiting = 'waiting' in d && queues.data ? d.waiting(queues.data) : 0;
          const title = t(`moderation.${d.key}.title`);
          const meta = t(`moderation.${d.key}.meta`);
          return (
            <ListRow
              key={d.route}
              title={title}
              meta={meta}
              leading={<ListRowIcon icon={d.icon} />}
              trailing={waiting > 0 ? <Text style={styles.figure}>{waiting}</Text> : undefined}
              accessibilityLabel={waiting > 0 ? t(`moderation.${d.key}.waiting`, { title, n: waiting, meta }) : undefined}
              onPress={() => navigation.navigate(d.route)}
            />
          );
        })}
      </ListGroup>
    </ScreenScaffold>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, typography }: Theme) {
  return StyleSheet.create({
    figure: { ...typography.figure, color: colors.ink },
  });
}
