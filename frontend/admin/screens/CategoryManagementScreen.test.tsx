import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderWithQuery } from '../../testUtils/renderWithProviders';
import { CategoryManagementScreen } from './CategoryManagementScreen';
import { deleteCategory } from '../../common/marketplace/services/listingsService';
import {
  createAdminCategory,
  fetchAdminCategoriesPage,
  updateAdminCategory,
} from '../services/adminService';
import type { AdminCategory } from '../types/categories';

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

jest.mock('../../common/marketplace/services/listingsService', () => ({
  deleteCategory: jest.fn(),
}));
jest.mock('../services/adminService', () => ({
  ...jest.requireActual('../services/adminService'),
  fetchAdminCategoriesPage: jest.fn(),
  createAdminCategory: jest.fn(),
  updateAdminCategory: jest.fn(),
}));

// The screen reads the raw admin list (D21) a page at a time; one page holds them all here.
const mockFetchPage = fetchAdminCategoriesPage as jest.Mock;
const mockFetchCategories = {
  mockResolvedValue: (rows: AdminCategory[]) => mockFetchPage.mockResolvedValue({ data: rows, next: null }),
  mockResolvedValueOnce: (rows: AdminCategory[]) => mockFetchPage.mockResolvedValueOnce({ data: rows, next: null }),
  mockRejectedValueOnce: (error: Error) => mockFetchPage.mockRejectedValueOnce(error),
};
const mockCreateCategory = createAdminCategory as jest.Mock;
const mockUpdateCategory = updateAdminCategory as jest.Mock;
const mockDeleteCategory = deleteCategory as jest.Mock;

const category = (overrides: Partial<AdminCategory> = {}): AdminCategory => ({
  id: 'cat-1',
  name: 'Seeds',
  name_ur: 'بیج',
  slug: 'seeds',
  icon: 'sprout',
  created_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

beforeEach(() => {
  mockFetchPage.mockReset();
  mockCreateCategory.mockReset();
  mockUpdateCategory.mockReset();
  mockDeleteCategory.mockReset();
});

describe('CategoryManagementScreen', () => {
  it('shows an empty state when there are no categories', async () => {
    mockFetchCategories.mockResolvedValue([]);
    await renderWithQuery(<CategoryManagementScreen />);
    expect(await screen.findByText('No categories yet')).toBeTruthy();
  });

  it('says the load failed, and retries, instead of an empty list (AD-11)', async () => {
    mockFetchCategories.mockRejectedValueOnce(new Error('boom'));
    await renderWithQuery(<CategoryManagementScreen />);
    expect(await screen.findByText("Couldn't load categories")).toBeTruthy();
    expect(screen.queryByText('No categories yet')).toBeNull();

    mockFetchCategories.mockResolvedValueOnce([category()]);
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('Seeds')).toBeTruthy();
  });

  it('lists categories by name only, without the system slug', async () => {
    mockFetchCategories.mockResolvedValue([category()]);
    await renderWithQuery(<CategoryManagementScreen />);
    expect(await screen.findByText('Seeds')).toBeTruthy();
    expect(screen.queryByText('seeds')).toBeNull();
  });

  it('creates a category from its name alone: the slug is made from it and there is no icon field (AD-15)', async () => {
    mockFetchCategories.mockResolvedValue([]);
    mockCreateCategory.mockResolvedValue(category());
    await renderWithQuery(<CategoryManagementScreen />);
    await screen.findByText('No categories yet');

    await fireEvent.press(screen.getByRole('button', { name: 'Add a category' }));
    expect(screen.queryByLabelText('Slug')).toBeNull();
    expect(screen.queryByLabelText(/Icon/)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Farm Tools & Sprayers');
    mockFetchCategories.mockResolvedValue([category({ id: 'cat-2', name: 'Farm Tools & Sprayers', slug: 'farm-tools-sprayers' })]);
    await fireEvent.press(screen.getByRole('button', { name: 'Add category' }));

    expect(mockCreateCategory).toHaveBeenCalledWith({ name: 'Farm Tools & Sprayers', name_ur: null, slug: 'farm-tools-sprayers', icon: null, image_url: null });
    expect(await screen.findByText('Farm Tools & Sprayers')).toBeTruthy();
  });

  it('says what is wrong beside the field instead of doing nothing', async () => {
    mockFetchCategories.mockResolvedValue([]);
    await renderWithQuery(<CategoryManagementScreen />);
    await screen.findByText('No categories yet');

    await fireEvent.press(screen.getByRole('button', { name: 'Add a category' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Add category' }));
    expect(await screen.findByText('Give the category a name of at least 2 letters')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Name'), 'بیج');
    await fireEvent.press(screen.getByRole('button', { name: 'Add category' }));
    expect(await screen.findByText('Use letters or numbers in the name')).toBeTruthy();
    expect(mockCreateCategory).not.toHaveBeenCalled();
  });

  it('keeps the sheet open and shows the reason when the server refuses', async () => {
    mockFetchCategories.mockResolvedValue([]);
    mockCreateCategory.mockRejectedValue(new Error('conflict'));
    await renderWithQuery(<CategoryManagementScreen />);
    await screen.findByText('No categories yet');

    await fireEvent.press(screen.getByRole('button', { name: 'Add a category' }));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Seeds');
    await fireEvent.press(screen.getByRole('button', { name: 'Add category' }));

    expect(await screen.findByText("Couldn't save the category")).toBeTruthy();
    expect(screen.getByLabelText('Name').props.value).toBe('Seeds');
  });

  it('renames a category and keeps its slug and icon', async () => {
    mockFetchCategories.mockResolvedValue([category()]);
    mockUpdateCategory.mockResolvedValue(category({ name: 'Seeds and saplings' }));
    await renderWithQuery(<CategoryManagementScreen />);

    await fireEvent.press(await screen.findByText('Seeds'));
    await fireEvent.press(await screen.findByText('Rename category'));
    expect(screen.getByLabelText('Name').props.value).toBe('Seeds');
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Seeds and saplings');
    await fireEvent.press(screen.getByRole('button', { name: 'Save category' }));

    expect(mockUpdateCategory).toHaveBeenCalledWith('cat-1', { name: 'Seeds and saplings', name_ur: 'بیج', slug: 'seeds', icon: 'sprout', image_url: null });
  });

  it('edits the Urdu name beside the English one and sends both (D21)', async () => {
    mockFetchCategories.mockResolvedValue([category({ name_ur: null })]);
    mockUpdateCategory.mockResolvedValue(category());
    await renderWithQuery(<CategoryManagementScreen />);

    expect(await screen.findByText('No Urdu name yet')).toBeTruthy();
    await fireEvent.press(screen.getByText('Seeds'));
    await fireEvent.press(await screen.findByText('Rename category'));
    expect(screen.getByLabelText('Name in Urdu').props.value).toBe('');
    await fireEvent.changeText(screen.getByLabelText('Name in Urdu'), '  بیج  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save category' }));

    expect(mockUpdateCategory).toHaveBeenCalledWith('cat-1', { name: 'Seeds', name_ur: 'بیج', slug: 'seeds', icon: 'sprout', image_url: null });
  });

  it('clears an Urdu name by sending null, so the marketplace falls back to the English', async () => {
    mockFetchCategories.mockResolvedValue([category()]);
    mockUpdateCategory.mockResolvedValue(category({ name_ur: null }));
    await renderWithQuery(<CategoryManagementScreen />);

    await fireEvent.press(await screen.findByText('Seeds'));
    await fireEvent.press(await screen.findByText('Rename category'));
    expect(screen.getByLabelText('Name in Urdu').props.value).toBe('بیج');
    await fireEvent.changeText(screen.getByLabelText('Name in Urdu'), ' ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save category' }));

    expect(mockUpdateCategory).toHaveBeenCalledWith('cat-1', { name: 'Seeds', name_ur: null, slug: 'seeds', icon: 'sprout', image_url: null });
  });

  it('deletes a category only after a confirmation that names it', async () => {
    mockFetchCategories.mockResolvedValue([category()]);
    mockDeleteCategory.mockResolvedValue(undefined);
    await renderWithQuery(<CategoryManagementScreen />);

    await fireEvent.press(await screen.findByText('Seeds'));
    await fireEvent.press(await screen.findByText('Delete Seeds'));
    expect(await screen.findByText('Delete Seeds?')).toBeTruthy();
    expect(mockDeleteCategory).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Delete Seeds' }));

    expect(mockDeleteCategory).toHaveBeenCalledWith('cat-1');
    expect(await screen.findByText('Seeds deleted')).toBeTruthy();
  });
  it('cancelling the confirmation deletes nothing', async () => {
    mockFetchCategories.mockResolvedValue([category()]);
    await renderWithQuery(<CategoryManagementScreen />);

    await fireEvent.press(await screen.findByText('Seeds'));
    await fireEvent.press(await screen.findByText('Delete Seeds'));
    await screen.findByText('Delete Seeds?');
    await fireEvent.press(screen.getByRole('button', { name: 'Go back' }));

    expect(mockDeleteCategory).not.toHaveBeenCalled();
  });
});
