// Application documents step: add, list and remove the files a dealer or expert must send.
import * as ImagePicker from 'expo-image-picker';
import { Plus } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';
import { Banner, Button, Card, ConfirmSheet, DocumentTile, PhotoViewer, StatusBadge } from '../../../components';
import { useTheme, type Theme } from '../../../../theme';
import { pickApplicationDocument, type PickedDocument } from '../../../../utils/documentPicker';
import { errorMessage } from '../../../../utils/errorMessage';
import { useApplicationDocuments, useAttachDocument, useDocumentUrl, useRemoveDocument, useRequiredDocuments } from '../../hooks/application';
import type { ApplicationDocument, ApplicationRole } from '../../types/application';
import { FormSkeleton, StepActions } from './StepParts';
import { useAuthText } from '../../i18n/translations';

export interface DocumentsStepProps {
  role: ApplicationRole;
  userId: string | undefined;
  /** False while the application is under review: the files are shown, nothing changes. */
  editable: boolean;
  /** An approved account (Settings, My documents): files are added or updated, each confirmed first, and none is
   * removed. An update is a newer file beside the earlier one. Nothing is marked "Needed": the account is approved. */
  keepFiles?: boolean;
  onDone?: () => void;
  /** Present when the step is in the wizard: Back goes to the details. */
  onBack?: () => void;
}

/**
 * The documents an applicant sends (SRDS §7, §10; §53 rules 4 and 5): one card per document the admin asks for, with
 * the files attached to it. A file comes from the camera, the gallery or the phone's files (PDF or image), goes
 * straight into the applicant's own folder of their role's bucket, and is then attached through the API. The phone keeps
 * nothing of it afterwards.
 */
export function DocumentsStep({ role, userId, editable, keepFiles = false, onDone, onBack }: DocumentsStepProps) {
  const theme = useTheme();
  const t = useAuthText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const required = useRequiredDocuments();
  const documents = useApplicationDocuments(role);
  const attach = useAttachDocument(role, userId);
  const remove = useRemoveDocument(role);
  const documentUrl = useDocumentUrl(role);
  const [busyFor, setBusyFor] = useState<string | null>(null);
  // An upload that failed is told inside the card of the document it was for, where the person is looking.
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [removing, setRemoving] = useState<ApplicationDocument | null>(null);
  const [cameraBlocked, setCameraBlocked] = useState(false);
  const [sending, setSending] = useState<{ file: PickedDocument; requiredDocumentId: string } | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [openFailure, setOpenFailure] = useState<string | null>(null);

  // "Take photo" does nothing once Android has stopped asking (the picker answers an empty result, like a cancel), so the
  // person is told why and sent to the setting. `canAskAgain` is false only after a refusal Android will not ask about
  // again: a plain cancel never shows this.
  const checkCamera = useCallback(async () => {
    try {
      const permission = await ImagePicker.getCameraPermissionsAsync();
      setCameraBlocked(permission.status === 'denied' && !permission.canAskAgain);
    } catch {
      setCameraBlocked(false);
    }
  }, []);

  useEffect(() => {
    if (!editable) return;
    checkCamera();
    // The person may have gone to the settings and come back.
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active') checkCamera();
    });
    return () => subscription.remove();
  }, [editable, checkCamera]);

  // Groups the uploaded files by the required document they belong to.
  const byRequirement = useMemo(() => {
    const groups = new Map<string | null, ApplicationDocument[]>();
    for (const document of documents.data ?? []) {
      const key = document.required_document_id;
      groups.set(key, [...(groups.get(key) ?? []), document]);
    }
    return groups;
  }, [documents.data]);

  // Uploads and attaches a picked file, and shows any error in that document's card.
  const send = async (file: PickedDocument, requiredDocumentId: string) => {
    try {
      setBusyFor(requiredDocumentId);
      await attach.mutateAsync({ file, requiredDocumentId });
    } catch (error) {
      setFailures(current => ({ ...current, [requiredDocumentId]: errorMessage(error) }));
    } finally {
      setBusyFor(null);
    }
  };

  // A photo opens in the zoomable viewer; a PDF in the phone's own reader, which does it better than an image view can.
  const view = async (document: ApplicationDocument) => {
    setOpenFailure(null);
    try {
      const url = await documentUrl.mutateAsync(document.id);
      if (document.mime_type?.startsWith('image/')) setPhoto(url);
      else await Linking.openURL(url);
    } catch (error) {
      setOpenFailure(errorMessage(error));
    }
  };

  // Picks a file. Where it cannot be taken back afterwards, it is sent only once the person has confirmed it.
  const add = async (requiredDocumentId: string) => {
    setFailures(current => ({ ...current, [requiredDocumentId]: '' }));
    try {
      const file = await pickApplicationDocument();
      checkCamera();
      if (!file) return;
      if (keepFiles) setSending({ file, requiredDocumentId });
      else await send(file, requiredDocumentId);
    } catch (error) {
      setFailures(current => ({ ...current, [requiredDocumentId]: errorMessage(error) }));
    }
  };

  if (required.isPending || documents.isPending) return <FormSkeleton />;
  if (required.error || documents.error) {
    return (
      <Banner
        tone="danger"
        title={t('documents.loadFailed')}
        actionLabel={t('common.tryAgain')}
        onAction={() => Promise.all([required.refetch(), documents.refetch()])}
      >
        {errorMessage(required.error ?? documents.error)}
      </Banner>
    );
  }

  const requirements = required.data ?? [];
  const mustHave = requirements.filter(requirement => requirement.is_required);
  const added = mustHave.filter(requirement => (byRequirement.get(requirement.id) ?? []).length > 0).length;
  const other = byRequirement.get(null) ?? [];
  return (
    <View style={styles.list}>
      {keepFiles ? <Text style={styles.hint}>{t('documents.keptHint')}</Text> : null}
      {openFailure ? (
        <Banner tone="danger" title={t('documents.openFailed')}>
          {openFailure}
        </Banner>
      ) : null}
      {editable && !keepFiles ? (
        <View style={styles.intro}>
          <Text style={styles.progress}>{t('documents.progress', { added, total: mustHave.length })}</Text>
          <Text style={styles.hint}>{t('documents.hint')}</Text>
        </View>
      ) : null}
      {editable && cameraBlocked ? (
        <Banner tone="warning" title={t('documents.cameraOffTitle')} actionLabel={t('documents.openSettings')} onAction={() => Linking.openSettings()}>
          {t('documents.cameraOffBody')}
        </Banner>
      ) : null}
      {requirements.map(requirement => {
        const files = byRequirement.get(requirement.id) ?? [];
        const status = files.length ? 'added' : requirement.is_required ? 'needed' : 'optional';
        const failure = failures[requirement.id];
        return (
          <Card key={requirement.id}>
            <View style={styles.header}>
              <Text style={styles.title}>{requirement.label}</Text>
              {keepFiles && status === 'needed' ? null : <StatusBadge kind="document" status={status} size="sm" />}
            </View>
            {requirement.description ? <Text style={styles.description}>{requirement.description}</Text> : null}
            {files.length ? (
              <View style={styles.files}>
                {files.map(file => (
                  <DocumentTile
                    key={file.id}
                    fileName={file.file_name}
                    mimeType={file.mime_type}
                    sizeBytes={file.size_bytes}
                    addedAt={file.created_at}
                    onView={() => view(file)}
                    onRemove={editable && !keepFiles ? () => setRemoving(file) : undefined}
                    onUpdate={keepFiles ? () => add(requirement.id) : undefined}
                    busy={(remove.isPending && remove.variables === file.id) || busyFor === requirement.id}
                  />
                ))}
              </View>
            ) : null}
            {failure ? (
              <View style={styles.files}>
                <Banner tone="danger" title={t('documents.addFailed')}>
                  {failure}
                </Banner>
              </View>
            ) : null}
            {editable ? (
              <View style={styles.add}>
                <Button
                  label={files.length ? t('documents.addAnother') : t('documents.addFirst')}
                  icon={Plus}
                  variant="secondary"
                  loading={busyFor === requirement.id}
                  onPress={() => add(requirement.id)}
                />
              </View>
            ) : null}
          </Card>
        );
      })}
      {other.length ? (
        <Card>
          <Text style={styles.title}>{t('documents.otherTitle')}</Text>
          <Text style={styles.description}>{t('documents.otherBody')}</Text>
          <View style={styles.files}>
            {other.map(file => (
              <DocumentTile
                key={file.id}
                fileName={file.file_name}
                mimeType={file.mime_type}
                sizeBytes={file.size_bytes}
                addedAt={file.created_at}
                onView={() => view(file)}
                onRemove={editable && !keepFiles ? () => setRemoving(file) : undefined}
                busy={remove.isPending && remove.variables === file.id}
              />
            ))}
          </View>
        </Card>
      ) : null}
      {onDone ? <StepActions onBack={onBack} primaryLabel={t('documents.continueToReview')} onPrimary={onDone} /> : null}

      <ConfirmSheet
        visible={sending !== null}
        onClose={() => setSending(null)}
        title={t('documents.sendTitle')}
        message={t('documents.sendMessage', { name: sending?.file.fileName ?? '' })}
        confirmLabel={t('documents.sendConfirm')}
        keepLabel={t('documents.sendCancel')}
        onConfirm={async () => {
          if (!sending) return;
          // Not awaited: the question closes, and the card it came from shows the upload.
          send(sending.file, sending.requiredDocumentId);
        }}
      />
      <PhotoViewer visible={photo !== null} onClose={() => setPhoto(null)} photos={photo ? [{ uri: photo }] : []} />

      <ConfirmSheet
        visible={removing !== null}
        onClose={() => setRemoving(null)}
        title={t('documents.removeTitle')}
        message={t('documents.removeMessage', { name: removing?.file_name ?? '' })}
        confirmLabel={t('documents.removeConfirm')}
        keepLabel={t('documents.keep')}
        destructive
        onConfirm={async () => {
          if (removing) await remove.mutateAsync(removing.id);
        }}
      />
    </View>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    list: { gap: space[3] },
    intro: { gap: space[1] },
    progress: { ...typography.bodyStrong, color: colors.ink },
    hint: { ...typography.body, color: colors.ink2 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
    title: { ...typography.bodyStrong, color: colors.ink, flexShrink: 1 },
    description: { ...typography.caption, color: colors.ink2, marginTop: space[1] },
    files: { gap: space[2], marginTop: space[2] },
    add: { marginTop: space[3] },
  });
}
