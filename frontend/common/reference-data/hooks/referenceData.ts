// React Query hooks for reference data (units, currencies) and the admin editor.
import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createRefDataRow,
  deleteRefDataRow,
  fetchRefDataRows,
  fetchUnits,
  updateRefDataRow,
  type RefDataTable,
} from '../services/referenceDataService';
import { queryKeys } from '../../../hooks/keys';

export type { RefDataTable };

/** Admin-curated reference data changes rarely, so a day-old copy is fine (an admin edit invalidates it at once). */
const REFERENCE_STALE_TIME = 24 * 60 * 60 * 1000;

// Loads the measurement units, cached for a day.
export function useUnits() {
  return useQuery({ queryKey: queryKeys.referenceData.units(), queryFn: fetchUnits, staleTime: REFERENCE_STALE_TIME });
}

/**
 * A stored unit code ("bag") as the reader's label ("بوری" in Urdu, "Bag" in English), D21: a unit is a system option,
 * so a listing stores its code and every screen shows the label in the language shown, read from `useUnits()`, which
 * the API already answers in the request's language. A code the list does not hold (one saved before the list
 * existed, such as "40kg bag") shows as it was saved, and so does every unit while the list is still loading. Only the
 * label changes: the code a form saves or sends stays the code.
 */
export function useUnitLabel(): (code: string | null | undefined) => string {
  const { data: units } = useUnits();
  const labels = useMemo(() => new Map((units ?? []).map(unit => [unit.code, unit.label])), [units]);
  return useCallback((code: string | null | undefined) => (code ? (labels.get(code) ?? code) : ''), [labels]);
}

/** The raw rows of one reference table, for the admin editor. */
export function useRefDataRows(table: RefDataTable) {
  return useQuery({ queryKey: queryKeys.referenceData.rows(table), queryFn: () => fetchRefDataRows(table), staleTime: 0 });
}

/** An edit must not leave any consumer (farm forms, the editor itself) serving the copy from before it. */
function useInvalidateReferenceData() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.referenceData.all });
}

// Creates a new row, or updates it when it has an id.
export function useSaveRefDataRow(table: RefDataTable) {
  const invalidate = useInvalidateReferenceData();
  return useMutation({
    mutationFn: ({ id, row }: { id?: string; row: Record<string, unknown> }) =>
      id ? updateRefDataRow(table, id, row) : createRefDataRow(table, row),
    onSuccess: invalidate,
  });
}

// Deletes a reference data row.
export function useDeleteRefDataRow(table: RefDataTable) {
  const invalidate = useInvalidateReferenceData();
  return useMutation({ mutationFn: (id: string) => deleteRefDataRow(table, id), onSuccess: invalidate });
}
