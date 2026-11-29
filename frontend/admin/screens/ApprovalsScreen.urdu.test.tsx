import React, { act } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithProviders } from '../../testUtils/renderWithProviders';
import { i18n } from '../../config/i18n';
import { ApprovalsScreen } from './ApprovalsScreen';
import { fetchDealerApplications } from '../services/adminService';
import { fetchExpertsForAdmin } from '../../expert/services/expertService';

jest.mock('../services/adminService', () => ({ fetchDealerApplications: jest.fn() }));
jest.mock('../../expert/services/expertService', () => ({ fetchExpertsForAdmin: jest.fn() }));

beforeEach(async () => {
  await act(() => i18n.changeLanguage('ur'));
  (fetchDealerApplications as jest.Mock).mockResolvedValue([
    {
      id: 'dealer-1',
      full_name: 'Dealer Bilal',
      account_status: 'pending',
      application_submitted_at: '2026-10-12T08:00:00Z',
      dealer_profile: { business_name: 'Hyderabad Agri Inputs' },
      dealer_documents: [],
    },
  ]);
  (fetchExpertsForAdmin as jest.Mock).mockResolvedValue([]);
});

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('ApprovalsScreen in Urdu (D21)', () => {
  it('shows the queue in Urdu; the names people typed stay as they are', async () => {
    await renderWithProviders(<ApprovalsScreen navigation={{ navigate: jest.fn() } as never} route={{} as never} />);

    expect(await screen.findByText('Dealer Bilal')).toBeTruthy();
    expect(screen.getByText(/Hyderabad Agri Inputs · .* کو بھیجی گئی/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ڈیلرز' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ماہرین' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'درکار دستاویزات' })).toBeTruthy();
    // The status chips are the shared vocabulary's words, the same as the row's badge.
    expect(screen.getAllByText('جانچ جاری ہے').length).toBeGreaterThan(0);
  });

  it('says in Urdu that no expert is waiting', async () => {
    await renderWithProviders(<ApprovalsScreen navigation={{ navigate: jest.fn() } as never} route={{} as never} />);
    await screen.findByText('Dealer Bilal');
    await fireEvent.press(screen.getByRole('button', { name: 'ماہرین' }));
    expect(await screen.findByText('کوئی درخواست منتظر نہیں')).toBeTruthy();
  });
});
