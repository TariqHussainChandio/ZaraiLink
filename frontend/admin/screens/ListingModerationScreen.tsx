// Admin: every marketplace listing, to hide or show it again.
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Photo,
  ChipRow,
  ListGroup,
  ListRow,
  QueryState,
  ScreenScaffold,
  Sheet,
  StatusBadge,
  TextField,
  type ChipOption,
} from '../../common/components';
import type { ListingStatus, ListingWithRelations } from '../../common/marketplace';
import { statusMeta } from '../../common/constants/status';
import { useTheme, type Theme } from '../../theme';
import { formatRs } from '../../utils/money';
import { useUnitLabel } from '../../common/reference-data';
import { AdminActionSheet, type AdminAction } from '../components/AdminActionSheet';
import { LoadMore } from '../components/LoadMore';
import { useModerationListingPages, useSetListingStatus } from '../hooks/admin';
import { useAdminText } from '../i18n/translations';

type Filter = ListingStatus | 'all';

const FILTERS: Filter[] = ['all', 'active', 'inactive', 'sold'];

/** Every listing, hidden and sold ones too, so the admin can hide one that breaks the rules and list it again (SRDS §8).
 * The API takes a status and nothing else for a listing, so no reason is asked; the audit row records who, what and when. */
export function ListingModerationScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const unitLabel = useUnitLabel();
  // The status words come from the shared vocabulary, so the filter, the badge and the action all say "Listed" and
  // "Hidden"; read at render, so they follow the language.
  const filterOptions: ChipOption<Filter>[] = FILTERS.map(value => ({
    value,
    label: value === 'all' ? t('listings.all') : statusMeta('listing', value).label,
  }));
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<ListingWithRelations | null>(null);
  const [action, setAction] = useState<AdminAction | null>(null);
  const setListingStatus = useSetListingStatus();

  const needle = search.trim().toLowerCase();
  const loadAll = needle.length > 0 || filter !== 'all';
  const query = useModerationListingPages(loadAll);
  const { rows, refetch } = query;

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const shown = rows.filter(
    l => (filter === 'all' || l.status === filter) && (!needle || `${l.title} ${l.owner?.full_name ?? ''}`.toLowerCase().includes(needle)),
  );

  // Prepares the confirm sheet to hide an active listing or restore a hidden one.
  const toggle = (listing: ListingWithRelations) => {
    const hiding = listing.status === 'active';
    setSelected(null);
    setAction(
      hiding
        ? {
            title: t('listings.hideTitle', { title: listing.title }),
            message: t('listings.hideMessage', { title: listing.title, seller: listing.owner?.full_name || t('listings.theSeller') }),
            confirmLabel: t('listings.hide'),
            destructive: true,
            run: () => setListingStatus.mutateAsync({ id: listing.id, status: 'inactive' }),
            done: t('listings.hidden'),
            undo: () => setListingStatus.mutateAsync({ id: listing.id, status: 'active' }),
          }
        : {
            title: t('listings.restoreTitle', { title: listing.title }),
            message: t('listings.restoreMessage', { title: listing.title }),
            confirmLabel: t('listings.restore'),
            run: () => setListingStatus.mutateAsync({ id: listing.id, status: 'active' }),
            done: t('listings.restored'),
            undo: () => setListingStatus.mutateAsync({ id: listing.id, status: 'inactive' }),
          },
    );
  };

  return (
    <>
      <ScreenScaffold onRefresh={() => refetch()} refreshing={query.isRefetching && !query.isFetchingNextPage}>
        <TextField label={t('listings.find')} placeholder={t('listings.findPlaceholder')} value={search} onChangeText={setSearch} autoCorrect={false} />
        <ChipRow options={filterOptions} value={filter} onChange={setFilter} />
        <QueryState
          query={query}
          failureTitle={t('listings.failed')}
          isEmpty={shown.length === 0 && !query.hasNextPage && !query.isFetching}
          empty={
            needle || filter !== 'all'
              ? { title: t('listings.noMatchTitle'), description: t('listings.noMatchHint') }
              : { title: t('listings.emptyTitle'), description: t('listings.emptyHint') }
          }
        >
          <ListGroup>
            {shown.map(listing => (
              <ListRow
                key={listing.id}
                leading={
                  listing.images[0] ? (
                    <Photo uri={listing.images[0]} style={styles.thumb} accessible={false} importantForAccessibility="no" />
                  ) : (
                    <View style={styles.thumb} />
                  )
                }
                title={listing.title}
                // The price sits under the title: beside it, "Rs 100/Kilogram" left the title and badge too narrow to read.
                meta={`${listing.owner?.full_name || t('listings.unknownSeller')} · ${t('listings.price', { price: formatRs(listing.price), unit: unitLabel(listing.unit) })}`}
                status={<StatusBadge kind="listing" status={listing.status} />}
                // A sold listing has nothing to moderate.
                onPress={listing.status === 'sold' ? undefined : () => setSelected(listing)}
              />
            ))}
          </ListGroup>
          <LoadMore hasMore={!!query.hasNextPage} loading={query.isFetchingNextPage} onLoadMore={() => query.fetchNextPage()} noun={t('listings.noun')} />
        </QueryState>
      </ScreenScaffold>

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title={selected?.title ?? t('listings.listing')}>
        <ListGroup>
          <ListRow
            title={selected?.status === 'active' ? t('listings.hide') : t('listings.restore')}
            meta={selected?.status === 'active' ? t('listings.hideMeta') : t('listings.restoreMeta')}
            onPress={() => selected && toggle(selected)}
          />
        </ListGroup>
      </Sheet>

      <AdminActionSheet action={action} onClose={() => setAction(null)} />
    </>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, size, radius }: Theme) {
  return StyleSheet.create({
    thumb: { width: size.thumb, height: size.thumb, borderRadius: radius.sm, backgroundColor: colors.surfaceSunken },
  });
}
