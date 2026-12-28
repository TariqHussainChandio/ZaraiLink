// My documents: an approved dealer or expert reads their application files and adds newer ones.
import React from 'react';
import { ScreenScaffold } from '../../components';
import { useAuthStore } from '../../../state/authStore';
import { DocumentsStep } from '../components/application/DocumentsStep';

/** Reached from the Account tab. The database lets an approved account add files and remove none
 * (20261229120000_approved_documents.sql), so what the admin approved stays on record. */
export function MyDocumentsScreen() {
  const role = useAuthStore(state => state.profile?.role);
  const userId = useAuthStore(state => state.user?.id);
  // Only dealers and experts have the row that leads here.
  if (role !== 'dealer' && role !== 'expert') return null;
  return (
    <ScreenScaffold>
      <DocumentsStep role={role} userId={userId} editable keepFiles />
    </ScreenScaffold>
  );
}
