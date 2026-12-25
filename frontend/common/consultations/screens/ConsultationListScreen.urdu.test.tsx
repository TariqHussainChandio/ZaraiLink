import React from 'react';
import { screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../../testUtils/renderWithProviders';
import { i18n } from '../../../config/i18n';
import { ConsultationListScreen } from './ConsultationListScreen';
import { fetchConsultationsForExpert, fetchConsultationsForUser } from '../services/consultationService';
import { useAuthStore } from '../../../state/authStore';
import type { ConsultationWithRelations } from '../../../expert/types/expert';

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
    useNavigation: () => ({ navigate: jest.fn() }),
    useRoute: () => ({ params: undefined }),
  };
});

jest.mock('../services/consultationService', () => ({
  fetchConsultationsForExpert: jest.fn(),
  fetchConsultationsForUser: jest.fn(),
}));

const consultation: ConsultationWithRelations = {
  id: 'c1',
  user_id: 'u1',
  expert_id: 'e1',
  subject: 'Yellowing wheat leaves',
  crop_id: null,
  problem_description: null,
  farm_id: null,
  images: ['a.jpg', 'b.jpg'],
  priority: 'high',
  status: 'requested',
  created_at: '2026-08-20T10:00:00.000Z',
  updated_at: '2026-08-20T10:00:00.000Z',
  user: { id: 'u1', full_name: 'Ali Raza', avatar_url: null },
  expert: { id: 'e1', full_name: 'Dr. Ahsan', avatar_url: null },
  crop: null,
};

beforeEach(async () => {
  await i18n.changeLanguage('ur');
  (fetchConsultationsForExpert as jest.Mock).mockReset();
  (fetchConsultationsForUser as jest.Mock).mockReset();
  useAuthStore.setState({ user: { id: 'u1' } as never, role: 'farmer' });
});

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('ConsultationListScreen in Urdu (D21)', () => {
  it('offers a farmer with no consultations a way to an expert, in Urdu', async () => {
    (fetchConsultationsForUser as jest.Mock).mockResolvedValue([]);
    await renderWithQuery(<ConsultationListScreen />);

    expect(await screen.findByText('ابھی کوئی مشورہ نہیں')).toBeTruthy();
    expect(screen.getByText('ماہر تلاش کریں')).toBeTruthy();
  });

  it('shows the chips, the priority and the photo count in Urdu; the subject stays as typed', async () => {
    (fetchConsultationsForUser as jest.Mock).mockResolvedValue([consultation]);
    await renderWithQuery(<ConsultationListScreen />);

    expect(await screen.findByText('Yellowing wheat leaves')).toBeTruthy();
    expect(screen.getByText('جاری')).toBeTruthy();
    expect(screen.getByText('حل شدہ')).toBeTruthy();
    expect(screen.getByText('زیادہ ترجیح')).toBeTruthy();
    expect(screen.getByText(/2 تصاویر/)).toBeTruthy();
  });
});
