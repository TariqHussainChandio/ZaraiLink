// Admin: queue of dealer and expert applications waiting for approval.
import { useFocusEffect } from '@react-navigation/native';
import { FileCheck } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { Avatar, Button, ChipRow, ListGroup, ListRow, QueryState, ScreenScaffold, StatusBadge } from '../../common/components';
import { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import { statusMeta } from '../../common/constants/status';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import { formatDay } from '../../utils/dates';
import { useDealerApplications, useExpertVerifications } from '../hooks/admin';
import { type AdminText, useAdminText } from '../i18n/translations';

type Role = 'dealer' | 'expert';
type Status = 'pending' | 'approved' | 'rejected';
const ROLES: Role[] = ['dealer', 'expert'];
const STATUSES: Status[] = ['pending', 'approved', 'rejected'];

interface Row {
  id: string;
  name: string;
  meta: string;
  status: Status;
}

const sent = (t: AdminText, at: string | null | undefined) =>
  at ? t('approvals.sent', { day: formatDay(at) }) : t('approvals.notSent');

/**
 * The admin's review queue (SRDS §12): dealer and expert applications that were submitted, oldest first, and those
 * already decided. A decision is made only from an application's own screen, after reading it and its documents.
 */
export function ApprovalsScreen({ navigation }: AdminScreenProps<typeof ADMIN_HOME_ROUTES.Approvals>) {
  const t = useAdminText();
  const [role, setRole] = useState<Role>('dealer');
  const roleOptions = ROLES.map(value => ({ value, label: t(`approvals.roles.${value}`) }));
  // The same words as the badge on each row and on the applicant's own screen (AD-17).
  const statusOptions = STATUSES.map(value => ({ value, label: statusMeta('application', value).label }));
  const [status, setStatus] = useState<Status>('pending');
  const dealers = useDealerApplications(status);
  const experts = useExpertVerifications(status);
  const query = role === 'dealer' ? dealers : experts;
  const { refetch } = query;

  // A decision made on the detail screen shows here on return.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const rows: Row[] =
    role === 'dealer'
      ? (dealers.data ?? []).map(d => ({
          id: d.id,
          name: d.full_name || t('approvals.unnamedDealer'),
          meta: [d.dealer_profile?.business_name, sent(t, d.application_submitted_at)].filter(Boolean).join(' · '),
          status: d.account_status,
        }))
      : (experts.data ?? []).map(e => ({
          id: e.id,
          name: e.profile?.full_name || t('approvals.unnamedExpert'),
          meta: [e.qualifications, sent(t, e.profile?.application_submitted_at)].filter(Boolean).join(' · '),
          status: e.profile?.account_status ?? 'pending',
        }));

  return (
    <ScreenScaffold onRefresh={() => refetch()} refreshing={query.isRefetching}>
      <ChipRow options={roleOptions} value={role} onChange={setRole} />
      <ChipRow options={statusOptions} value={status} onChange={setStatus} />
      <Button
        label={t('approvals.requiredDocuments')}
        icon={FileCheck}
        variant="quiet"
        size="sm"
        fullWidth={false}
        onPress={() => navigation.navigate(ADMIN_HOME_ROUTES.RequiredDocuments)}
      />
      <QueryState
        query={query}
        failureTitle={t('approvals.failed')}
        isEmpty={rows.length === 0}
        empty={{
          title: status === 'pending' ? t('approvals.emptyPending') : t(`approvals.empty.${status}`),
          description: status === 'pending' ? t('approvals.emptyPendingHint') : undefined,
        }}
      >
        <ListGroup>
          {rows.map(item => (
            <ListRow
              key={item.id}
              leading={<Avatar name={item.name} />}
              title={item.name}
              meta={item.meta}
              status={<StatusBadge kind="application" status={item.status} />}
              onPress={() => navigation.navigate(ADMIN_HOME_ROUTES.ApplicationDetail, { role, id: item.id })}
            />
          ))}
        </ListGroup>
      </QueryState>
    </ScreenScaffold>
  );
}
