// Admin: list of disease knowledge entries, filtered by review status.
import { useFocusEffect } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BookOpen } from 'lucide-react-native';
import { type ChipOption, ChipRow, ListRow, ScreenState, StatusBadge } from '../../common/components';
import { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import { useTheme, type Theme } from '../../theme';
import { useDiseaseKnowledge } from '../hooks/admin';
import { statusMeta } from '../../common/constants/status';
import { useAdminText } from '../i18n/translations';

type Filter = 'all' | 'pending_review' | 'reviewed';
const FILTERS: { value: Filter; key: string }[] = [
  { value: 'all', key: 'all' },
  { value: 'pending_review', key: 'pending' },
  { value: 'reviewed', key: 'reviewed' },
];

/**
 * The disease knowledge base the AI report reads (SRDS §37): one entry per class the model can predict. An entry stays
 * pending until a qualified agronomist reviews it; edits are audited by the API (BR-15).
 */
export function DiseaseKnowledgeScreen({ navigation }: AdminScreenProps<typeof ADMIN_HOME_ROUTES.DiseaseKnowledge>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const filterOptions: ChipOption<Filter>[] = FILTERS.map(({ value, key }) => ({ value, label: t(`knowledge.${key}`) }));
  const query = useDiseaseKnowledge();
  const { refetch } = query;
  const [filter, setFilter] = useState<Filter>('all');

  // An edit or a review on the entry's screen shows here on return.
  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const emptyTitle =
    filter === 'pending_review'
      ? t('knowledge.emptyPending')
      : filter === 'reviewed'
        ? t('knowledge.emptyReviewed')
        : t('knowledge.empty');

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <ChipRow options={filterOptions} value={filter} onChange={setFilter} />
        <Text style={styles.intro}>{t('knowledge.intro')}</Text>
      </View>
      <ScreenState
        query={query}
        errorTitle={t('knowledge.failed')}
        // The filter runs on this phone, so "empty" means nothing matches the chosen chip.
        isEmpty={data => !data.some(entry => filter === 'all' || entry.review_status === filter)}
        empty={{ title: emptyTitle, icon: BookOpen }}
      >
        {data => (
          <FlashList
            data={data
              .filter(entry => filter === 'all' || entry.review_status === filter)
              .sort((a, b) => a.crop.localeCompare(b.crop) || a.disease.localeCompare(b.disease))}
            keyExtractor={item => item.class_label}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <ListRow
                title={t('knowledge.rowTitle', { crop: item.crop, disease: item.disease })}
                // D21: the Urdu advice has its own review; the badge is the English one.
                meta={t('knowledge.rowMeta', { label: item.class_label, status: statusMeta('knowledge', item.review_status_ur ?? 'pending_review').label })}
                trailing={<StatusBadge kind="knowledge" status={item.review_status} size="sm" />}
                onPress={() => navigation.navigate(ADMIN_HOME_ROUTES.DiseaseKnowledgeEdit, { classLabel: item.class_label })}
              />
            )}
          />
        )}
      </ScreenState>
    </View>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.surface },
    filters: { gap: space[2], paddingTop: space[3], paddingHorizontal: space[4] },
    intro: { ...typography.caption, color: colors.ink2 },
    list: { padding: space[4] },
  });
}
