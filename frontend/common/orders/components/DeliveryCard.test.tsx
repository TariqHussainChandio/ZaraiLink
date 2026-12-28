import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { DeliveryCard } from './DeliveryCard';
import type { Order } from '../types/orders';

const order = (overrides: Partial<Order> = {}): Order =>
  ({
    id: 'order-1',
    order_number: 123,
    fulfilment: 'delivery',
    delivery_address: 'House 4, Canal Road',
    delivery_city: 'Sargodha',
    contact_phone: '+923001234567',
    buyer_note: 'Near the mosque',
    ...overrides,
  }) as Order;

describe('DeliveryCard', () => {
  it('shows the order number, where to deliver, whom to call and the note', async () => {
    await render(<DeliveryCard order={order()} />);
    expect(screen.getByText('Order ZL-000123')).toBeTruthy();
    expect(screen.getByLabelText('Deliver to House 4, Canal Road, Sargodha')).toBeTruthy();
    expect(screen.getByLabelText('Phone \u2066+923001234567\u2069')).toBeTruthy();
    expect(screen.getByLabelText('Note Near the mosque')).toBeTruthy();
  });

  it('says the buyer collects a pickup order, with no address', async () => {
    await render(<DeliveryCard order={order({ fulfilment: 'pickup', delivery_address: null, delivery_city: null })} />);
    expect(screen.getByText('The buyer collects this order.')).toBeTruthy();
    expect(screen.queryByText('Deliver to')).toBeNull();
  });

  it('says so when no address was recorded, instead of leaving a blank', async () => {
    await render(<DeliveryCard order={order({ delivery_address: null, delivery_city: null, contact_phone: null, buyer_note: null })} />);
    expect(screen.getByText('No address was recorded for this order.')).toBeTruthy();
    expect(screen.queryByText('Phone')).toBeNull();
  });
});
