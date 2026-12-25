import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../testUtils/renderWithProviders';
import { i18n } from '../../config/i18n';
import { DiseaseResultScreen } from './DiseaseResultScreen';
import { fetchDiseaseCaseWithPrediction } from '../services/diseaseService';
import { APP_TABS, CONSULTATIONS_ROUTES } from '../../common/constants/routes';
import type { DiseaseCaseWithPrediction, DiseaseReport } from '../types/disease';

const mockTabNavigate = jest.fn();
let mockRouteParams: Record<string, unknown> = {};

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
    useRoute: () => ({ params: mockRouteParams }),
  };
});

jest.mock('../../navigation/stacks/useAppTabNavigation', () => ({
  useAppTabNavigation: () => ({ navigate: mockTabNavigate }),
}));

jest.mock('../services/diseaseService', () => ({ fetchDiseaseCaseWithPrediction: jest.fn() }));

const mockFetchCase = fetchDiseaseCaseWithPrediction as jest.Mock;

// The report as the server sends it in Urdu (C2): its text is data and is shown as it comes.
const report = (overrides: Partial<DiseaseReport> = {}): DiseaseReport => ({
  predicted_disease: 'ٹماٹر — پچھیتا جھلساؤ',
  class_label: 'Tomato___Late_blight',
  crop: 'ٹماٹر',
  disease: 'پچھیتا جھلساؤ',
  confidence_score: 0.78,
  confidence_band: 'confident',
  is_healthy: false,
  symptoms: ['پتوں پر گہرے دھبے'],
  treatment: ['متاثرہ پتے ہٹا دیں'],
  precautions: ['اوپر سے پانی نہ دیں'],
  advisory: 'پتوں کا نمونہ پچھیتے جھلساؤ کی طرف اشارہ کرتا ہے۔',
  review_status: 'reviewed',
  disclaimer: 'یہ AI کا مشورہ ہے، تشخیص نہیں۔',
  model_version: 'v1',
  created_at: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const diseaseCase = (overrides: Partial<DiseaseCaseWithPrediction> = {}): DiseaseCaseWithPrediction =>
  ({
    id: 'case-1',
    user_id: 'farmer-1',
    crop_id: 'crop-1',
    image_signed_url: 'https://example.com/leaf.jpg?token=signed',
    created_at: '2026-01-01T00:00:00.000Z',
    crop: { id: 'crop-1', name: 'ٹماٹر' },
    status: 'predicted',
    failure_reason: null,
    prediction: null,
    report: report(),
    ...overrides,
  }) as DiseaseCaseWithPrediction;

beforeEach(async () => {
  await act(() => i18n.changeLanguage('ur'));
  jest.clearAllMocks();
  mockRouteParams = { diseaseCaseId: 'case-1', cropMatches: true, chosenCropName: 'ٹماٹر' };
});

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('DiseaseResultScreen in Urdu (D21, BR-13)', () => {
  it("shows the app's own headings and confidence in Urdu, and the server's report as it came", async () => {
    mockFetchCase.mockResolvedValue(diseaseCase());
    await renderWithQuery(<DiseaseResultScreen />);

    expect(await screen.findByText('پچھیتا جھلساؤ')).toBeTruthy();
    expect(screen.getByText('یہ ایک مشورہ ہے، تشخیص نہیں')).toBeTruthy();
    expect(screen.getByText('یہ AI کا مشورہ ہے، تشخیص نہیں۔')).toBeTruthy();
    expect(screen.getByText('ممکن')).toBeTruthy();
    expect(screen.getByText('اسکین کو کچھ حد تک یقین ہے: 78% مطابقت')).toBeTruthy();
    expect(screen.getByText('علامات')).toBeTruthy();
    expect(screen.getByText('علاج: ابھی کیا کریں')).toBeTruthy();
    expect(screen.getByText('احتیاطی تدابیر')).toBeTruthy();
    expect(screen.getByText(/پتوں پر گہرے دھبے/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'ماہر سے پوچھیں' })).toBeTruthy();
  });

  it('hands the case to an expert with an Urdu subject', async () => {
    mockFetchCase.mockResolvedValue(diseaseCase());
    await renderWithQuery(<DiseaseResultScreen />);
    await screen.findByText('پچھیتا جھلساؤ');
    await fireEvent.press(screen.getByRole('button', { name: 'ماہر سے پوچھیں' }));

    expect(mockTabNavigate).toHaveBeenCalledWith(APP_TABS.Consultations, {
      screen: CONSULTATIONS_ROUTES.ExpertList,
      initial: false,
      params: expect.objectContaining({
        prefill: expect.objectContaining({ subject: 'بیماری کا مشورہ: ٹماٹر — پچھیتا جھلساؤ' }),
      }),
    });
  });

  it('explains a crop mismatch in Urdu and gives no advice', async () => {
    mockRouteParams = { diseaseCaseId: 'case-1', cropMatches: false, chosenCropName: 'آلو' };
    mockFetchCase.mockResolvedValue(diseaseCase());
    await renderWithQuery(<DiseaseResultScreen />);

    expect(await screen.findByText('یہ آلو نہیں لگتا')).toBeTruthy();
    expect(screen.queryByText('علامات')).toBeNull();
  });
});
