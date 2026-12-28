// Inventory: button that exports a report as a CSV file and opens it.
import { Download } from 'lucide-react-native';
import React from 'react';
import { Linking } from 'react-native';
import { Button, useToast } from '../../common/components';
import { inventoryErrorMessage } from '../hooks/errors';
import { useCreateExport } from '../hooks/inventory';
import { isOfflineWrite } from '../hooks/mutation';
import { useInventoryText } from '../i18n/translations';
import type { ReportName, ReportRange, Scope } from '../types/inventory';

/**
 * "Export CSV": the server writes the report to the dealer's private exports folder and returns a signed link that
 * expires in ten minutes, which the phone opens at once with the system's own handler (maintainer decision:
 * `Linking.openURL`, no new native module). The link is never kept: each press makes a new one, so an expired link
 * cannot be opened from here. Offline it is refused before anything is sent, like every write; a link the phone cannot
 * open says so instead of showing the system's error.
 */
export function ExportButton({ report, range, scope }: ExportButtonProps) {
  const t = useInventoryText();
  const toast = useToast();
  const create = useCreateExport();

  // Asks the API for the CSV export and opens its download link.
  const onExport = async () => {
    let url: string;
    try {
      ({ url } = await create.mutateAsync({
        report,
        from: range?.from ?? null,
        to: range?.to ?? null,
        location_id: scope?.locationId ?? null,
        unit: scope?.unit ?? null,
      }));
    } catch (error) {
      toast.error(isOfflineWrite(error) ? t('exportButton.offline') : inventoryErrorMessage(error));
      return;
    }
    try {
      await Linking.openURL(url);
      toast.success(t('exportButton.ready'));
    } catch {
      // The file was made but the phone could not open its link.
      toast.error(t('exportButton.notOpened'));
    }
  };

  return <Button label={t('exportButton.label')} variant="secondary" icon={Download} loading={create.isPending} onPress={onExport} />;
}

export interface ExportButtonProps {
  report: ReportName;
  /** The period of a period report; reconciliation has none (it is all-time). */
  range?: ReportRange;
  /** The place and unit the screen is showing, so the file matches it. */
  scope?: Scope;
}
