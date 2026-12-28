import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AfterSaleSection, type AfterSaleSectionProps } from './AfterSaleSection';
import { sendOrderAction } from '../services/ordersService';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import type { OrderWithItems } from '../types/orders';

jest.mock('../services/ordersService', () => ({ sendOrderAction: jest.fn() }));

const mockSend = sendOrderAction as jest.Mock;
const NOW = Date.parse('2026-12-27T12:00:00Z');

const order = (overrides: Partial<OrderWithItems> = {}) =>
  ({ id: 'order-1', status: 'delivered', delivered_at: '2026-12-26T12:00:00Z', total: 550, ...overrides }) as OrderWithItems;

const show = (props: Partial<AfterSaleSectionProps>) =>
  renderWithQuery(<AfterSaleSection order={order()} isBuyer={false} isSeller={false} paidToSeller={null} openedAt={NOW} {...props} />);

beforeEach(() => mockSend.mockReset().mockResolvedValue(undefined));

it('offers the buyer a return for 7 days after delivery, and not after', async () => {
  await show({ isBuyer: true });
  expect(screen.getByText('Return this order')).toBeTruthy();
});

it('offers no return once the week has passed', async () => {
  await show({ isBuyer: true, order: order({ delivered_at: '2026-12-01T12:00:00Z' }) });
  expect(screen.queryByText('Return this order')).toBeNull();
});

it('lets the seller accept a requested return', async () => {
  await show({ isSeller: true, order: order({ order_return: { status: 'requested', reason: 'Damp' } }) });
  expect(screen.getByText('Damp')).toBeTruthy();
  await fireEvent.press(screen.getByText('Accept the return'));
  const buttons = screen.getAllByRole('button', { name: 'Accept the return' });
  await fireEvent.press(buttons[buttons.length - 1]!);
  await waitFor(() => expect(mockSend).toHaveBeenCalledWith('order-1', { kind: 'decide', approve: true }));
});

it('asks the seller whether returned goods can be sold again', async () => {
  await show({ isSeller: true, order: order({ status: 'delivery_failed', delivered_at: null }) });
  await fireEvent.press(screen.getByText('Goods are back'));
  await fireEvent.press(screen.getByText('Back, but damaged'));
  await waitFor(() => expect(mockSend).toHaveBeenCalledWith('order-1', { kind: 'goodsReceived', resellable: false }));
});

it('records the refund of what the seller was paid', async () => {
  await show({ isSeller: true, paidToSeller: 550, order: order({ status: 'returned' }) });
  await fireEvent.press(screen.getByText('Record the refund'));
  await fireEvent.press(screen.getByText('Cash'));
  await waitFor(() => expect(mockSend).toHaveBeenCalledWith('order-1', { kind: 'refund', amount: 550, method: 'cash' }));
});

it('owes no refund by hand when the buyer paid online or nothing', async () => {
  await show({ isSeller: true, order: order({ status: 'returned' }) });
  expect(screen.queryByText('Record the refund')).toBeNull();
});

it('lets only the buyer confirm a sent refund', async () => {
  const refund = { amount: 550, method: 'cash' as const, sent_at: '2026-12-27T10:00:00Z', confirmed_at: null };
  await show({ isSeller: true, order: order({ status: 'returned', refund }) });
  expect(screen.queryByText('I got the money back')).toBeNull();
});

it('asks the seller for the goods an admin ruled must come back', async () => {
  await show({ isSeller: true, order: order({ status: 'returned', admin_action_reason: 'Send it back' }) });
  await fireEvent.press(screen.getByText('Goods are back'));
  await fireEvent.press(screen.getByText('Back, can be sold again'));
  await waitFor(() => expect(mockSend).toHaveBeenCalledWith('order-1', { kind: 'goodsReceived', resellable: true }));
});

it('drops an unanswered return once the order is disputed, when it can no longer be answered', async () => {
  await show({ isSeller: true, order: order({ status: 'disputed', order_return: { status: 'requested', reason: 'Damp' } }) });
  expect(screen.queryByText('Accept the return')).toBeNull();
  expect(screen.queryByText('Damp')).toBeNull();
});
