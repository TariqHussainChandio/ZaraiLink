// List of the user's consultations, split into active and past.
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { ChipRow, QueryState, ScreenScaffold } from '../../components';
import { ListGap } from '../components/ListGap';
import { ConsultationCard } from '../components/ConsultationCard';
import { CONSULTATIONS_ROUTES } from '../../constants/routes';
import { useConsultationAttachmentUrls, useConsultations } from '../hooks/consultations';
import { isActiveStatus } from '../utils/requests';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import { useConsultationsText } from '../i18n/translations';

/** Which half of the list is shown; a dashboard figure opens the half it counts (`show` route param, D20). */
export type ConsultationListShow = 'active' | 'resolved';
// The two tabs: active or past consultations.
type Show = ConsultationListShow;

const SHOW_VALUES: Show[] = ['active', 'resolved'];

// Registered in two different navigators (the requester-side ConsultationsNavigator and
// ExpertNavigator's own consultations stack) with the same route names but different param
// list types — untyped navigation here, matching NotificationListScreen's approach.
/** Every consultation of the signed-in person, split into the ones still being worked on and the ones that are over
 * (resolved, closed, declined, cancelled or expired: each card still carries its own status). */
export function ConsultationListScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useConsultationsText();
  // The Active / Resolved chips, in the current language.
  const showOptions = useMemo(() => SHOW_VALUES.map(value => ({ value, label: t(`list.${value}`) })), [t]);
  const userId = useAuthStore(state => state.user?.id);
  const role = useAuthStore(state => state.role);
  const navigation = useNavigation<any>();
  const isExpert = role === 'expert';
  const asked = (useRoute().params as { show?: Show } | undefined)?.show;
  const [show, setShow] = useState<Show>(asked ?? 'active');
  // Opened again from another figure while already mounted (a tab keeps its screens): show what that figure counts. The
  // state is adjusted during render when the request changes, React's pattern for state derived from a prop.
  const [lastAsked, setLastAsked] = useState(asked);
  if (asked !== lastAsked) {
    setLastAsked(asked);
    if (asked) setShow(asked);
  }
  const query = useConsultations(isExpert, !!userId);
  const { refetch } = query;
  const consultations = useMemo(() => query.data ?? [], [query.data]);
  // The consultations of the chosen tab.
  const shown = useMemo(
    () => consultations.filter(c => isActiveStatus(c.status) === (show === 'active')),
    [consultations, show],
  );

  // The first photo of each case, signed so the queue shows the leaf.
  const firstPhotos = useMemo(() => shown.flatMap(c => c.images.slice(0, 1)), [shown]);
  const { data: photoUrls = {} } = useConsultationAttachmentUrls(firstPhotos);

  useFocusEffect(
    useCallback(() => {
      if (userId) refetch();
    }, [userId, refetch]),
  );

  const nothingAtAll = consultations.length === 0;
  const empty = nothingAtAll
    ? {
        title: isExpert ? t('list.expertNone') : t('list.none'),
        description: isExpert ? t('list.expertNoneDescription') : t('list.noneDescription'),
        actionLabel: isExpert ? undefined : t('list.findExpert'),
        onAction: isExpert ? undefined : () => navigation.navigate(CONSULTATIONS_ROUTES.ExpertList),
      }
    : {
        title: show === 'active' ? t('list.nothingActive') : t('list.nothingResolved'),
        description: show === 'active' ? t('list.chooseResolved') : t('list.finishedHere'),
      };

  return (
    <ScreenScaffold scroll={false}>
      {nothingAtAll ? null : <ChipRow options={showOptions} value={show} onChange={setShow} />}
      <QueryState query={query} isEmpty={shown.length === 0} empty={empty} failureTitle={t('list.loadFailed')}>
        <View style={styles.list}>
          <FlashList
            data={shown}
            extraData={photoUrls}
            keyExtractor={item => item.id}
            ItemSeparatorComponent={ListGap}
            renderItem={({ item }) => (
              <ConsultationCard
                consultation={item}
                photoUrl={photoUrls[item.images[0] ?? '']}
                counterpartyName={(isExpert ? item.user?.full_name : item.expert?.full_name) || t('shared.unknown')}
                onPress={() =>
                  navigation.navigate(CONSULTATIONS_ROUTES.ConsultationDetail, {
                    consultationId: item.id,
                  })
                }
              />
            )}
          />
        </View>
      </QueryState>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({
    list: { flex: 1 },
  });
}
