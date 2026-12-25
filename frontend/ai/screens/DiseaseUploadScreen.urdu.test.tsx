import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { createTestQueryClient, renderWithQuery } from '../../testUtils/renderWithProviders';
import { queryKeys } from '../../hooks/keys';
import { i18n } from '../../config/i18n';
import { DiseaseUploadScreen } from './DiseaseUploadScreen';
import { fetchSupportedCrops } from '../services/diseaseService';
import { takePhoto } from '../../utils/photoPicker';
import type { Crop } from '../../common/marketplace/types/marketplace';

const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return { ...actual, useNavigation: () => ({ navigate: mockNavigate }) };
});
jest.mock('../../navigation/stacks/useAppTabNavigation', () => ({ useAppTabNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('expo-image-picker', () => ({ getCameraPermissionsAsync: jest.fn() }));
jest.mock('../../utils/photoPicker', () => ({ takePhoto: jest.fn(), pickFromLibrary: jest.fn() }));
jest.mock('../services/diseaseService', () => ({ fetchSupportedCrops: jest.fn() }));

// The model's crops as the server lists them (key and English name); the shared crops table answers in Urdu (C2).
const supported = [
  { key: 'bell-pepper', name: 'Bell pepper' },
  { key: 'maize', name: 'Maize' },
  { key: 'tomato', name: 'Tomato' },
];
const crops: Crop[] = [{ id: 'crop-7', name: 'ٹماٹر', category: null }];

beforeEach(async () => {
  await act(() => i18n.changeLanguage('ur'));
  jest.clearAllMocks();
  (fetchSupportedCrops as jest.Mock).mockResolvedValue(supported);
});

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('DiseaseUploadScreen in Urdu (D21)', () => {
  it('names the crops in Urdu by key and links the Urdu crop row', async () => {
    (takePhoto as jest.Mock).mockResolvedValue([{ uri: 'file://leaf.jpg', fileName: 'leaf.jpg', mimeType: 'image/jpeg' }]);
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(queryKeys.marketplace.crops(), crops);
    await renderWithQuery(<DiseaseUploadScreen />, queryClient);

    expect(await screen.findByText('ہم شملہ مرچ، مکئی اور ٹماٹر چیک کر سکتے ہیں۔ کسی اور فصل کے لیے ماہر سے پوچھیں۔')).toBeTruthy();
    expect(screen.getByText('دن کی روشنی')).toBeTruthy();

    await fireEvent.press(screen.getByText('فصل چنیں'));
    await fireEvent.press(await screen.findByText('ٹماٹر'));
    await fireEvent.press(screen.getByText('تصویر لیں'));
    await fireEvent.press(await screen.findByText('یہ تصویر چیک کریں'));

    expect(mockNavigate).toHaveBeenCalledWith('DiseaseProcessing', expect.objectContaining({ cropId: 'crop-7', cropKey: 'tomato', cropName: 'ٹماٹر' }));
  });
});
