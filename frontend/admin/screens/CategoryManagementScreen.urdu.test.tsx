import React, { act } from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../testUtils/renderWithProviders';
import { i18n } from '../../config/i18n';
import { CategoryManagementScreen } from './CategoryManagementScreen';
import { fetchAdminCategoriesPage, updateAdminCategory } from '../services/adminService';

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
  };
});

jest.mock('../../common/marketplace/services/listingsService', () => ({ deleteCategory: jest.fn() }));
jest.mock('../services/adminService', () => ({
  ...jest.requireActual('../services/adminService'),
  fetchAdminCategoriesPage: jest.fn(),
  createAdminCategory: jest.fn(),
  updateAdminCategory: jest.fn(),
}));

const seeds = { id: 'cat-1', name: 'Seeds', name_ur: 'بیج', slug: 'seeds', icon: 'sprout', created_at: '2026-01-01T00:00:00Z' };

beforeEach(async () => {
  await act(() => i18n.changeLanguage('ur'));
  (fetchAdminCategoriesPage as jest.Mock).mockReset().mockResolvedValue({ data: [seeds], next: null });
  (updateAdminCategory as jest.Mock).mockReset().mockResolvedValue(seeds);
});

afterEach(async () => {
  await act(() => i18n.changeLanguage('en'));
});

describe('CategoryManagementScreen in Urdu (D21)', () => {
  it('renames from the raw English name on an Urdu console, so no Urdu is saved as the English', async () => {
    await renderWithQuery(<CategoryManagementScreen />);

    // The list shows the stored English name with the Urdu one under it, not a name translated for the console.
    expect(await screen.findByText('Seeds')).toBeTruthy();
    expect(screen.getByText('بیج')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'زمرہ شامل کریں' })).toBeTruthy();

    await fireEvent.press(screen.getByText('Seeds'));
    await fireEvent.press(await screen.findByText('زمرے کا نام بدلیں'));
    expect(screen.getByLabelText('نام (انگریزی)').props.value).toBe('Seeds');
    expect(screen.getByLabelText('اردو میں نام').props.value).toBe('بیج');

    await fireEvent.changeText(screen.getByLabelText('اردو میں نام'), 'بیج اور پنیری');
    await fireEvent.press(screen.getByRole('button', { name: 'زمرہ محفوظ کریں' }));
    expect(updateAdminCategory).toHaveBeenCalledWith('cat-1', { name: 'Seeds', name_ur: 'بیج اور پنیری', slug: 'seeds', icon: 'sprout', image_url: null });
  });

  it('types the Urdu name right to left, aligned right, whatever the layout', async () => {
    await renderWithQuery(<CategoryManagementScreen />);
    await fireEvent.press(await screen.findByText('Seeds'));
    await fireEvent.press(await screen.findByText('زمرے کا نام بدلیں'));
    const style = [screen.getByLabelText('اردو میں نام').props.style].flat(Infinity);
    expect(style).toEqual(expect.arrayContaining([expect.objectContaining({ writingDirection: 'rtl', textAlign: 'right' })]));
  });
});
