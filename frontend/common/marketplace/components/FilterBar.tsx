// Marketplace filter bar: search box with recent searches, and a sheet to sort and filter.
import { History, SlidersHorizontal, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, ChipRow, IconButton, SelectField, Sheet, TextField, type SelectOption } from '../../components';
import { useCategories, useListingCount, useListingFilterOptions } from '../hooks/marketplace';
import { useRecentSearches, useSearchHistoryStore } from '../../../state/searchHistoryStore';
import type { ListingSort } from '../types/marketplace';
import { useTheme, type Theme } from '../../../theme';
import { useMarketplaceText } from '../i18n/translations';
import { formatRs } from '../../../utils/money';
import { digitsOnly, parseWhole } from '../utils/digits';

/** How long typing must pause before the feed is asked again: one request per word, not one per letter (MK-13). */
const SEARCH_DEBOUNCE_MS = 400;

/** The dropdowns' "no choice" options; SelectField needs a string id for them. */
const ALL_CATEGORIES = 'all';
const ALL_CITIES = '__all_cities__';
const SORTS: ListingSort[] = ['newest', 'price_asc', 'price_desc', 'rating'];

// The filters in the "more filters" panel.
interface MoreFilters {
  minPrice: number | null;
  maxPrice: number | null;
  city: string | null;
  categoryId: string | null;
  sort: ListingSort;
}

// Props for FilterBar.
export interface FilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  minPrice: number | null;
  maxPrice: number | null;
  city: string | null;
  categoryId: string | null;
  sort: ListingSort;
  onApplyMoreFilters: (filters: MoreFilters) => void;
}

/** The market's search box, sort and filters, and a removable chip for each filter in force. An empty box that has
 * the focus offers this account's recent searches. The sheet asks for exactly what the API can do: order, price range,
 * city and category, and its button says how many listings the choice would show. Every choice comes from the platform
 * as it is now: the categories, the cities that have listings for sale, and the lowest and highest price. */
export function FilterBar({
  search,
  onSearchChange,
  minPrice,
  maxPrice,
  city,
  categoryId,
  sort,
  onApplyMoreFilters,
}: FilterBarProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useMarketplaceText();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [text, setText] = useState(search);
  const [draftMin, setDraftMin] = useState('');
  const [draftMax, setDraftMax] = useState('');
  const [draftCity, setDraftCity] = useState('');
  const [draftCategory, setDraftCategory] = useState<string | null>(null);
  const [draftSort, setDraftSort] = useState<ListingSort>(sort);
  const [searching, setSearching] = useState(false);
  const recent = useRecentSearches();
  const remember = useSearchHistoryStore(state => state.remember);
  const clearRecent = useSearchHistoryStore(state => state.clear);
  // The categories the platform lists now, from the database, never a list kept in the app: one an admin adds appears
  // here the next time the filters open (they are asked for again then, see openSheet).
  const { data: categories = [], refetch: refetchCategories } = useCategories();
  // The category choices, starting with "All categories".
  const categoryOptions = useMemo<SelectOption[]>(
    () => [{ id: ALL_CATEGORIES, label: t('filters.allCategories') }, ...categories.map(category => ({ id: category.id, label: category.name }))],
    [categories, t],
  );
  const { data: options, refetch: refetchOptions } = useListingFilterOptions();
  // A city chosen before is kept in the list even when nothing is for sale there any more, so it still reads as chosen.
  const cityOptions = useMemo<SelectOption[]>(() => {
    const cities = options?.cities ?? [];
    const listed = city && !cities.some(name => name.toLowerCase() === city.toLowerCase()) ? [city, ...cities] : cities;
    return [{ id: ALL_CITIES, label: t('filters.allCities') }, ...listed.map(name => ({ id: name, label: name }))];
  }, [options?.cities, city, t]);
  const priceHint =
    options?.min_price != null && options.max_price != null
      ? t('filters.priceHint', { min: formatRs(options.min_price), max: formatRs(options.max_price) })
      : undefined;
  const categoryName = categoryId ? categories.find(category => category.id === categoryId)?.name : undefined;

  // The last text this bar sent up, so a change that did not come from typing (Clear filters on an empty result) can be
  // told apart and put back into the box.
  const sent = useRef(search);
  useEffect(() => {
    if (search !== sent.current) {
      sent.current = search;
      setText(search);
    }
  }, [search]);
  useEffect(() => {
    const trimmed = text.trim();
    if (trimmed === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = trimmed;
      onSearchChange(trimmed);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, onSearchChange]);

  // Sends the typed search if it changed, and remembers it.
  const submitSearch = () => {
    const trimmed = text.trim();
    remember(trimmed);
    if (trimmed !== sent.current) {
      sent.current = trimmed;
      onSearchChange(trimmed);
    }
  };

  const activeCount = [minPrice, maxPrice, city, categoryId].filter(v => v !== null).length;

  // Opens the sheet with what is in force now.
  const openSheet = () => {
    setDraftMin(minPrice === null ? '' : String(minPrice));
    setDraftMax(maxPrice === null ? '' : String(maxPrice));
    setDraftCity(city ?? '');
    setDraftCategory(categoryId);
    setDraftSort(sort);
    refetchCategories();
    refetchOptions();
    setSheetOpen(true);
  };

  const min = parseWhole(draftMin);
  const max = parseWhole(draftMax);
  const rangeError = min !== null && max !== null && max <= min ? t('filters.rangeError') : undefined;

  // Applies the panel's filters and closes it.
  const apply = () => {
    if (rangeError) return;
    onApplyMoreFilters({ minPrice: min, maxPrice: max, city: draftCity || null, categoryId: draftCategory, sort: draftSort });
    setSheetOpen(false);
  };

  // Clears the panel's filters and closes it.
  const clear = () => {
    onApplyMoreFilters({ minPrice: null, maxPrice: null, city: null, categoryId: null, sort: 'newest' });
    setSheetOpen(false);
  };

  // What the button would show, asked for as the choices change.
  const count = useListingCount(
    { search: text.trim() || undefined, minPrice: min ?? undefined, maxPrice: max ?? undefined, city: draftCity || undefined, categoryId: draftCategory ?? undefined },
    sheetOpen && !rangeError,
  );
  const show = count.data === undefined ? t('filters.showResults') : t('filters.showCount', { count: count.data });

  const priceFilter =
    minPrice !== null && maxPrice !== null
      ? t('filters.range', { min: formatRs(minPrice), max: formatRs(maxPrice) })
      : minPrice !== null
        ? t('filters.from', { min: formatRs(minPrice) })
        : maxPrice !== null
          ? t('filters.under', { max: formatRs(maxPrice) })
          : null;
  const active = [
    priceFilter ? { key: 'price', label: priceFilter, remove: () => onApplyMoreFilters({ minPrice: null, maxPrice: null, city, categoryId, sort }) } : null,
    city ? { key: 'city', label: city, remove: () => onApplyMoreFilters({ minPrice, maxPrice, city: null, categoryId, sort }) } : null,
    categoryName ? { key: 'category', label: categoryName, remove: () => onApplyMoreFilters({ minPrice, maxPrice, city, categoryId: null, sort }) } : null,
  ].filter((filter): filter is { key: string; label: string; remove: () => void } => filter !== null);

  return (
    <View style={styles.container}>
      <View style={styles.searchRow}>
        <View style={styles.searchField}>
          <TextField
            placeholder={t('filters.searchPlaceholder')}
            accessibilityLabel={t('filters.searchLabel')}
            value={text}
            onChangeText={setText}
            returnKeyType="search"
            onSubmitEditing={submitSearch}
            onFocus={() => setSearching(true)}
            onBlur={() => setSearching(false)}
          />
        </View>
        <View style={styles.filterButton}>
          <IconButton
            icon={SlidersHorizontal}
            label={t('filters.title')}
            count={activeCount}
            countLabel={n => t('filters.countOn', { count: n })}
            onPress={openSheet}
          />
        </View>
      </View>

      {searching && !text && recent.length > 0 ? (
        <View style={styles.active}>
          {recent.map(term => (
            <Pressable
              key={term}
              style={styles.activeChip}
              onPress={() => {
                setText(term);
                sent.current = term;
                onSearchChange(term);
              }}
              android_ripple={{ color: theme.colors.ripple }}
              hitSlop={theme.components.hitSlop(theme.size.chip)}
              accessibilityRole="button"
              accessibilityLabel={t('filters.searchFor', { term })}
            >
              <History color={theme.colors.ink2} size={theme.size.iconSm} />
              <Text style={styles.activeLabel}>{term}</Text>
            </Pressable>
          ))}
          <Button label={t('filters.clearRecent')} variant="quiet" size="sm" fullWidth={false} onPress={clearRecent} />
        </View>
      ) : null}

      {active.length > 0 ? (
        <View style={styles.active}>
          {active.map(filter => (
            <Pressable
              key={filter.key}
              style={styles.activeChip}
              onPress={filter.remove}
              android_ripple={{ color: theme.colors.ripple }}
              hitSlop={theme.components.hitSlop(theme.size.chip)}
              accessibilityRole="button"
              accessibilityLabel={t('filters.removeFilter', { label: filter.label })}
            >
              <Text style={styles.activeLabel}>{filter.label}</Text>
              <X color={theme.colors.ink2} size={theme.size.iconSm} />
            </Pressable>
          ))}
        </View>
      ) : null}

      <Sheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={t('filters.title')}
        footer={
          <View style={styles.footer}>
            <Button label={show} disabled={rangeError !== undefined} onPress={apply} />
            <Button label={t('shared.clearFilters')} variant="quiet" onPress={clear} />
          </View>
        }
      >
        <View style={styles.panelBody}>
          <Text style={styles.label} accessibilityRole="header">
            {t('filters.sortBy')}
          </Text>
          <ChipRow wrap options={SORTS.map(value => ({ value, label: t(`sort.${value}`) }))} value={draftSort} onChange={setDraftSort} />

          <View style={styles.priceRow}>
            <View style={styles.priceField}>
              <TextField
                testID="filter-min-price"
                label={t('filters.lowestPrice')}
                placeholder={options?.min_price != null ? String(Math.floor(options.min_price)) : undefined}
                prefix="Rs"
                numeric
                keyboardType="number-pad"
                value={draftMin}
                onChangeText={value => setDraftMin(digitsOnly(value))}
              />
            </View>
            <View style={styles.priceField}>
              <TextField
                testID="filter-max-price"
                label={t('filters.highestPrice')}
                placeholder={options?.max_price != null ? String(Math.ceil(options.max_price)) : undefined}
                prefix="Rs"
                numeric
                keyboardType="number-pad"
                value={draftMax}
                onChangeText={value => setDraftMax(digitsOnly(value))}
                error={rangeError}
              />
            </View>
          </View>

          {priceHint ? <Text style={styles.hint}>{priceHint}</Text> : null}

          <SelectField
            label={t('shared.city')}
            value={draftCity || ALL_CITIES}
            options={cityOptions}
            onSelect={id => setDraftCity(id === ALL_CITIES ? '' : id)}
          />

          <SelectField
            label={t('shared.category')}
            value={draftCategory ?? ALL_CATEGORIES}
            options={categoryOptions}
            onSelect={id => setDraftCategory(id === ALL_CATEGORIES ? null : id)}
            searchable={false}
          />
        </View>
      </Sheet>
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, size, radius, borders, typography }: Theme) {
  return StyleSheet.create({
    container: { paddingTop: space[3] },
    searchRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
    searchField: { flex: 1 },
    filterButton: { width: size.touchMin, height: size.input, alignItems: 'center', justifyContent: 'center' },
    active: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginBottom: space[3] },
    activeChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[1],
      minHeight: size.chip,
      paddingHorizontal: space[3],
      borderRadius: radius.sm,
      borderWidth: borders.control,
      borderColor: colors.lineStrong,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    activeLabel: { ...typography.label, color: colors.ink },
    panelBody: { gap: space[3] },
    label: { ...typography.label, color: colors.ink },
    hint: { ...typography.caption, color: colors.ink2 },
    footer: { gap: space[2] },
    priceRow: { flexDirection: 'row', gap: space[3] },
    priceField: { flex: 1 },
  });
}
