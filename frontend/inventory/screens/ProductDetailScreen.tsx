// Inventory: product detail with stock per location, linked listings and recent history.
import { Link2, Pencil, Unlink, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import {
  Banner,
  Button,
  Card,
  ListGroup,
  ListRow,
  ScreenState,
  SelectField,
  StatusBadge,
  useToast,
} from '../../common/components';
import { QuickActions } from '../../common/components/dashboards/QuickActions';
import { useTheme } from '../../theme';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { formatMoney, formatQuantity, productStatus } from '../components/format';
import { MovementRow } from '../components/MovementRow';
import { makeScreenStyles } from '../components/screenStyles';
import { Section } from '../components/Section';
import { inventoryErrorMessage } from '../hooks/errors';
import {
  useLinkListing,
  useListingOptions,
  useMovements,
  useProduct,
  useUnlinkListing,
} from '../hooks/inventory';
import { useLookups } from '../hooks/lookups';
import { useInventoryText } from '../i18n/translations';
import {
  INVENTORY_ROUTES,
  type InventoryScreenProps,
} from '../types/navigation';

// How many recent movements the history shows.
const HISTORY_ROWS = 20;

/** One product: its stock at each location, its recent movements and the marketplace listings it feeds (D8). */
export function ProductDetailScreen({
  route,
  navigation,
}: InventoryScreenProps<typeof INVENTORY_ROUTES.ProductDetail>) {
  const t = useInventoryText();
  const theme = useTheme();
  const styles = useMemo(() => makeScreenStyles(theme), [theme]);
  const { productId } = route.params;
  const result = useProduct(productId);
  const { data: product, refetch, isRefetching } = result;
  const movements = useMovements({ productId });
  const { locationById } = useLookups();
  const [linking, setLinking] = useState(false);
  const [listingId, setListingId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [unlinking, setUnlinking] = useState<{ id: string; title: string } | null>(null);
  const listingOptions = useListingOptions(linking);
  const link = useLinkListing(productId);
  const unlink = useUnlinkListing(productId);
  const toast = useToast();

  // Ids of the listings already linked to this product.
  const linkedIds = useMemo(
    () => new Set((product?.listings ?? []).map(listing => listing.id)),
    [product],
  );
  // The listings the dealer can still link.
  const choices = useMemo(
    () =>
      (listingOptions.data ?? [])
        .filter(option => !linkedIds.has(option.id))
        .map(option => ({ id: option.id, label: option.title })),
    [listingOptions.data, linkedIds],
  );

  if (!product) {
    return (
      <View style={styles.screen}>
        <ScreenState query={result} errorTitle={t('productDetail.error')} />
      </View>
    );
  }

  // Opens a stock operation form for this product.
  const operate = (operation: 'in' | 'out' | 'adjust' | 'transfer') =>
    navigation.navigate(INVENTORY_ROUTES.Operation, { operation, productId });

  // Links the chosen listing to this product.
  const onLink = async () => {
    if (!listingId) return;
    setLinkError(null);
    try {
      await link.mutateAsync(listingId);
      setListingId(null);
      setLinking(false);
      toast.success(t('productDetail.linked'));
    } catch (err) {
      setLinkError(inventoryErrorMessage(err));
    }
  };

  // Unlinks the chosen listing from this product.
  const onUnlink = async () => {
    if (!unlinking) return;
    setLinkError(null);
    try {
      await unlink.mutateAsync(unlinking.id);
      toast.success(t('productDetail.unlinked'));
    } catch (err) {
      setLinkError(inventoryErrorMessage(err));
    }
    setUnlinking(null);
  };

  // The latest movements of this product.
  const history = (movements.data ?? []).slice(0, HISTORY_ROWS);

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />
      }
    >
      <Card style={styles.actions}>
        <View style={styles.row}>
          <Text style={[styles.body, theme.typography.titleLg]}>
            {product.name}
          </Text>
        </View>
        <Text
          style={styles.caption}
        >{t(product.is_active ? 'productDetail.sku' : 'productDetail.skuInactive', { sku: product.sku })}</Text>
        <View style={styles.row}>
          <Text style={[styles.figure, theme.typography.figureLg]}>
            {formatQuantity(product.total_quantity, product.unit)}
          </Text>
          <StatusBadge kind="stock" status={productStatus(product)} />
        </View>
        {/* The figure above is the total; the status is the default location's, as the alerts judge it (F3). */}
        <Text style={styles.caption}>
          {t('productDetail.atDefault', { quantity: formatQuantity(product.default_location_quantity, product.unit) })}
        </Text>
        <Text style={styles.caption}>
          {[
            t('productDetail.reorderAt', { quantity: formatQuantity(product.reorder_threshold, product.unit) }),
            product.cost_price != null
              ? t('productDetail.cost', { price: formatMoney(product.cost_price) })
              : null,
            product.selling_price != null
              ? t('productDetail.price', { price: formatMoney(product.selling_price) })
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <Button
          label={t('productDetail.edit')}
          variant="secondary"
          icon={Pencil}
          onPress={() =>
            navigation.navigate(INVENTORY_ROUTES.ProductForm, { productId })
          }
        />
      </Card>

      <QuickActions
        actions={[
          { label: t('operations.in'), onPress: () => operate('in') },
          { label: t('operations.out'), onPress: () => operate('out') },
          { label: t('operations.adjust'), onPress: () => operate('adjust') },
          { label: t('operations.transfer'), onPress: () => operate('transfer') },
        ]}
      />

      <Section title={t('productDetail.stockByLocation')}>
        {(product.stock ?? []).length === 0 ? (
          <Text style={styles.caption}>{t('productDetail.noStock')}</Text>
        ) : (
          <ListGroup>
            {(product.stock ?? []).map(level => (
              <ListRow
                key={level.location_id}
                title={locationById.get(level.location_id)?.name ?? t('productDetail.location')}
                meta={
                  locationById.get(level.location_id)?.is_default
                    ? t('productDetail.defaultMeta')
                    : undefined
                }
                trailing={
                  <Text style={styles.figure}>
                    {formatQuantity(level.quantity, product.unit)}
                  </Text>
                }
              />
            ))}
          </ListGroup>
        )}
      </Section>

      <Section title={t('productDetail.listings')}>
        <Text style={styles.caption}>{t('productDetail.listingsHelp')}</Text>
        {(product.listings ?? []).length > 0 ? (
          <ListGroup>
            {(product.listings ?? []).map(listing => (
              <ListRow
                key={listing.id}
                title={listing.title}
                trailing={
                  <Button
                    label={t('productDetail.unlink')}
                    variant="quiet"
                    size="sm"
                    icon={Unlink}
                    fullWidth={false}
                    accessibilityLabel={t('productDetail.unlinkListing', { title: listing.title })}
                    onPress={() => setUnlinking({ id: listing.id, title: listing.title })}
                  />
                }
              />
            ))}
          </ListGroup>
        ) : (
          <Text style={styles.body}>{t('productDetail.notLinked')}</Text>
        )}
        {linkError ? (
          <Banner tone="danger" title={t('productDetail.linkError')}>
            {linkError}
          </Banner>
        ) : null}
        {linking ? (
          <Card style={styles.actions}>
            <SelectField
              label={t('productDetail.yourListing')}
              placeholder={
                listingOptions.isPending
                  ? t('productDetail.loadingListings')
                  : t('productDetail.chooseListing')
              }
              value={listingId}
              options={choices}
              onSelect={setListingId}
              loading={listingOptions.isPending}
              error={
                listingOptions.error
                  ? inventoryErrorMessage(listingOptions.error)
                  : undefined
              }
            />
            {!listingOptions.isPending &&
            choices.length === 0 &&
            !listingOptions.error ? (
              <Text style={styles.caption}>{t('productDetail.noChoices')}</Text>
            ) : null}
            <View style={styles.row}>
              <Button
                label={t('productDetail.link')}
                icon={Link2}
                fullWidth={false}
                onPress={onLink}
                loading={link.isPending}
                disabled={!listingId}
              />
              <Button
                label={t('productDetail.cancel')}
                icon={X}
                variant="quiet"
                fullWidth={false}
                onPress={() => setLinking(false)}
              />
            </View>
          </Card>
        ) : (
          <Button
            label={t('productDetail.linkAListing')}
            variant="secondary"
            icon={Link2}
            onPress={() => setLinking(true)}
          />
        )}
      </Section>

      <Section
        title={t('productDetail.movementHistory')}
        actionLabel={t('productDetail.all')}
        onAction={() =>
          navigation.navigate(INVENTORY_ROUTES.Movements, { productId })
        }
      >
        {history.length === 0 ? (
          <Text style={styles.caption}>
            {t(movements.isPending ? 'productDetail.loadingMovements' : 'productDetail.noMovements')}
          </Text>
        ) : (
          <ListGroup>
            {history.map(movement => (
              <MovementRow
                key={movement.id}
                movement={movement}
                productName={product.name}
                locationName={locationById.get(movement.location_id)?.name}
              />
            ))}
          </ListGroup>
        )}
      </Section>
      <ConfirmSheet
        visible={unlinking !== null}
        title={t('productDetail.unlinkTitle')}
        message={t('productDetail.unlinkMessage', { title: unlinking?.title ?? '' })}
        confirmLabel={t('productDetail.unlink')}
        confirmIcon={Unlink}
        destructive
        loading={unlink.isPending}
        onConfirm={onUnlink}
        onClose={() => setUnlinking(null)}
      />
    </ScrollView>
  );
}
