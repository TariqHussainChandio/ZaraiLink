import React from 'react';
import { Text } from 'react-native';
import { screen } from '@testing-library/react-native';
import { createTestQueryClient, renderWithQuery } from '../../../testUtils/renderWithProviders';
import { queryKeys } from '../../../hooks/keys';
import { useUnitLabel } from './referenceData';

jest.mock('../services/referenceDataService', () => ({ fetchUnits: jest.fn(() => new Promise(() => undefined)) }));

// Draws each code through the hook, one line per code.
function Labels({ codes }: { codes: (string | null)[] }) {
  const unitLabel = useUnitLabel();
  return (
    <>
      {codes.map((code, index) => (
        <Text key={index}>{`[${unitLabel(code)}]`}</Text>
      ))}
    </>
  );
}

// D21: a listing stores the unit's code; screens show the label the API gave in the request's language.
describe('useUnitLabel (D21)', () => {
  it('shows a stored code by the label of the units list, which the API sends in the language shown', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(queryKeys.referenceData.units(), [
      { id: '1', code: 'bag', label: 'بوری', applies_to: 'quantity' },
      { id: '2', code: 'kg', label: 'کلو گرام', applies_to: 'weight' },
    ]);
    await renderWithQuery(<Labels codes={['bag', 'kg', '40kg bag', null]} />, queryClient);
    expect(screen.getByText('[بوری]')).toBeTruthy();
    expect(screen.getByText('[کلو گرام]')).toBeTruthy();
    // A unit saved before the list existed shows as it was saved; no unit reads as nothing.
    expect(screen.getByText('[40kg bag]')).toBeTruthy();
    expect(screen.getByText('[]')).toBeTruthy();
  });

  it('shows the code as saved while the list is still loading', async () => {
    await renderWithQuery(<Labels codes={['bag']} />);
    expect(screen.getByText('[bag]')).toBeTruthy();
  });
});
