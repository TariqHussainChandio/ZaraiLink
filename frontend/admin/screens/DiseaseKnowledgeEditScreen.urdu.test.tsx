import React, { act } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../testUtils/renderWithProviders';
import { i18n } from '../../config/i18n';
import { DiseaseKnowledgeEditScreen } from './DiseaseKnowledgeEditScreen';
import { fetchDiseaseKnowledgeEntry, reviewDiseaseKnowledge, reviewDiseaseKnowledgeUrdu } from '../services/adminService';
import type { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import type { DiseaseKnowledgeEntry } from '../types/ai';

jest.mock('../services/adminService', () => ({
  fetchDiseaseKnowledgeEntry: jest.fn(),
  reviewDiseaseKnowledge: jest.fn(),
  reviewDiseaseKnowledgeUrdu: jest.fn(),
  updateDiseaseKnowledge: jest.fn(),
}));

const LABEL = 'Tomato___Early_blight';
const entry: DiseaseKnowledgeEntry = {
  class_label: LABEL,
  crop: 'Tomato',
  disease: 'Early blight',
  is_healthy: false,
  symptoms: ['Brown rings'],
  treatment: [],
  precautions: [],
  advisory: 'Remove affected leaves.',
  review_status: 'reviewed',
  reviewed_by: 'admin-1',
  reviewed_at: '2026-10-01T00:00:00+00:00',
  crop_ur: 'ٹماٹر',
  disease_ur: 'اگیتا جھلساؤ',
  symptoms_ur: ['بھورے دائرے'],
  treatment_ur: [],
  precautions_ur: [],
  advisory_ur: 'متاثرہ پتے ہٹا دیں۔',
  review_status_ur: 'pending_review',
  updated_at: '2026-10-01T00:00:00+00:00',
};

const props = {
  navigation: { navigate: jest.fn() },
  route: { params: { classLabel: LABEL } },
} as unknown as AdminScreenProps<typeof ADMIN_HOME_ROUTES.DiseaseKnowledgeEdit>;

beforeEach(async () => {
  await act(() => i18n.changeLanguage('ur'));
  (fetchDiseaseKnowledgeEntry as jest.Mock).mockReset().mockResolvedValue(entry);
  (reviewDiseaseKnowledge as jest.Mock).mockReset();
  (reviewDiseaseKnowledgeUrdu as jest.Mock).mockReset().mockResolvedValue({ ...entry, review_status_ur: 'reviewed' });
});

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('DiseaseKnowledgeEditScreen in Urdu (D21)', () => {
  it('shows both languages with their own review state, and signs off the Urdu on its own route', async () => {
    await renderWithQuery(<DiseaseKnowledgeEditScreen {...props} />);
    await screen.findByText(LABEL);

    expect(screen.getByText('انگریزی')).toBeTruthy();
    expect(screen.getByText('اردو')).toBeTruthy();
    expect(screen.getByLabelText('فصل (انگریزی)').props.value).toBe('Tomato');
    expect(screen.getByLabelText('فصل (اردو)').props.value).toBe('ٹماٹر');
    // The shared status words: the English is reviewed, the Urdu still waits for its agronomist.
    expect(screen.getByText('جانچ ہو چکی')).toBeTruthy();
    expect(screen.getByText('زرعی ماہر کی جانچ باقی ہے')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'اردو کو جانچ شدہ قرار دیں' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'جانچ کی تصدیق کریں' }));

    expect(reviewDiseaseKnowledgeUrdu).toHaveBeenCalledWith(LABEL);
    expect(reviewDiseaseKnowledge).not.toHaveBeenCalled();
    expect(await screen.findByText('اردو مشورہ جانچ شدہ قرار دیا گیا')).toBeTruthy();
  });
});
