import React from 'react';
import { act, screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../testUtils/renderWithProviders';
import { i18n } from '../../config/i18n';
import { ExpertDashboardScreen } from './DashboardScreen';
import { fetchExpertProfile } from '../services/expertService';
import { fetchConsultationsForExpert } from '../../common/consultations/services/consultationService';
import { useAuthStore } from '../../state/authStore';
import type { ConsultationWithRelations, ExpertWithProfile } from '../types/expert';

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  const { useEffect } = jest.requireActual('react');
  return {
    ...actual,
    useFocusEffect: (effect: () => void) =>
      useEffect(() => {
        effect();
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []),
    useNavigation: () => ({ navigate: jest.fn(), getParent: () => ({ navigate: jest.fn() }) }),
  };
});

jest.mock('../services/expertService', () => ({ fetchExpertProfile: jest.fn() }));
jest.mock('../../common/consultations/services/consultationService', () => ({
  fetchConsultationsForExpert: jest.fn(),
  updateConsultationStatus: jest.fn(),
}));

const mockFetchExpertProfile = fetchExpertProfile as jest.Mock;
const mockFetchConsultationsForExpert = fetchConsultationsForExpert as jest.Mock;

const profile = (status: ExpertWithProfile['verification_status']): ExpertWithProfile => ({
  id: 'expert1',
  qualifications: 'PhD Agronomy',
  degree: 'PhD',
  experience: '10 years',
  professional_description: 'Crop specialist',
  location: null,
  contact: '0300-0000000',
  years_experience: null,
  institution_affiliation: null,
  verification_status: status,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  profile: { id: 'expert1', full_name: 'Dr. Ahsan', avatar_url: null },
  expert_specializations: [{ specialization: 'plant_diseases' }],
});

const request: ConsultationWithRelations = {
  id: 'c1',
  user_id: 'u1',
  expert_id: 'expert1',
  subject: 'Yellowing wheat leaves',
  crop_id: null,
  problem_description: null,
  farm_id: null,
  images: [],
  priority: 'medium',
  status: 'requested',
  created_at: '2026-08-20T10:00:00.000Z',
  updated_at: '2026-08-20T10:00:00.000Z',
  user: { id: 'u1', full_name: 'Ali Raza', avatar_url: null },
  expert: { id: 'expert1', full_name: 'Dr. Ahsan', avatar_url: null },
  crop: null,
};

beforeEach(async () => {
  await act(() => i18n.changeLanguage('ur'));
  mockFetchExpertProfile.mockReset();
  mockFetchConsultationsForExpert.mockReset();
  useAuthStore.setState({ user: { id: 'expert1' } as never });
});

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('ExpertDashboardScreen in Urdu (D21)', () => {
  it('shows the figures and the empty list in Urdu', async () => {
    mockFetchExpertProfile.mockResolvedValue(profile('approved'));
    mockFetchConsultationsForExpert.mockResolvedValue([]);
    await renderWithQuery(<ExpertDashboardScreen />);

    expect(await screen.findByText('کوئی نئی درخواست نہیں')).toBeTruthy();
    expect(screen.getAllByText('نئی درخواستیں').length).toBeGreaterThan(0);
    expect(screen.getByText('جاری کیس')).toBeTruthy();
    expect(screen.getByText('حل شدہ')).toBeTruthy();
    expect(screen.getByText('تجزیہ')).toBeTruthy();
  });

  it('shows the pending-review banner in Urdu; a request keeps the subject as typed', async () => {
    mockFetchExpertProfile.mockResolvedValue(profile('pending'));
    mockFetchConsultationsForExpert.mockResolvedValue([request]);
    await renderWithQuery(<ExpertDashboardScreen />);

    expect(await screen.findByText('درخواست جائزے کے لیے زیرِ غور ہے')).toBeTruthy();
    expect(await screen.findByText('Yellowing wheat leaves')).toBeTruthy();
  });
});
