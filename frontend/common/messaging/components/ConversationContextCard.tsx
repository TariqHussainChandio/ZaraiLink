// The order or listing a conversation is about, at the top of the chat (U5); tapping it opens that.
import React from 'react';
import { ListGroup, ListRow, Photo, StatusBadge } from '../../components';
import { useListingsByIds } from '../../marketplace';
import { orderNumberLabel, useOrderDetail } from '../../orders';
import { APP_TABS, MARKETPLACE_ROUTES, ORDERS_ROUTES } from '../../constants/routes';
import { navigateInTab } from '../../../navigation/navigateInTab';
import { useAppTabNavigation } from '../../../navigation/stacks/useAppTabNavigation';
import { useTheme } from '../../../theme';
import { formatRs } from '../../../utils/money';
import { useMessagingText } from '../i18n/translations';
import type { ConversationContextType } from '../types/messaging';

function Picture({ uri }: { uri?: string | null }) {
  const { size, radius } = useTheme();
  if (!uri) return null;
  return (
    <Photo uri={uri} style={{ width: size.thumb, height: size.thumb, borderRadius: radius.sm }} accessible={false} importantForAccessibility="no" />
  );
}

function OrderContext({ id }: { id: string }) {
  const t = useMessagingText();
  const tabs = useAppTabNavigation();
  const order = useOrderDetail(id).data?.order;
  if (!order) return null;
  return (
    <ListGroup>
      <ListRow
        leading={<Picture uri={order.order_items[0]?.image_url} />}
        title={t('chatScreen.aboutOrder', { number: orderNumberLabel(order.order_number) })}
        meta={formatRs(order.total)}
        status={<StatusBadge kind="order" status={order.status} />}
        onPress={() => navigateInTab(tabs, APP_TABS.Orders, ORDERS_ROUTES.OrderDetail, { orderId: order.id })}
      />
    </ListGroup>
  );
}

// A listing that is no longer for sale is not shown.
function ListingContext({ id }: { id: string }) {
  const tabs = useAppTabNavigation();
  const [listing] = useListingsByIds([id]);
  if (!listing) return null;
  return (
    <ListGroup>
      <ListRow
        leading={<Picture uri={listing.images[0]} />}
        title={listing.title}
        meta={formatRs(listing.price)}
        onPress={() => navigateInTab(tabs, APP_TABS.Marketplace, MARKETPLACE_ROUTES.ListingDetail, { listingId: listing.id })}
      />
    </ListGroup>
  );
}

export function ConversationContextCard({ type, id }: { type: ConversationContextType; id: string }) {
  if (type === 'order') return <OrderContext id={id} />;
  if (type === 'listing') return <ListingContext id={id} />;
  return null;
}
