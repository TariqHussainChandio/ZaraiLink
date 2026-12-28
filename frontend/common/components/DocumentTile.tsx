// Tile for one attached document: type icon, name, size, and view or remove buttons.
import { FileText, Image as ImageIcon } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { type Theme, useTheme } from '../../theme';
import { useCommonText } from '../../config/commonText';
import { formatDay } from '../../utils/dates';
import { Button } from './Button';

export interface DocumentTileProps {
  fileName: string;
  /** From Storage, e.g. "application/pdf" or "image/jpeg"; unknown while a file is still uploading. */
  mimeType?: string | null;
  sizeBytes?: number | null;
  /** When the file arrived (ISO time): it tells a renewed document from the one it follows. */
  addedAt?: string | null;
  onView?: () => void;
  onRemove?: () => void;
  /** Sends a newer copy. The actions then sit under the name, so two of them never squeeze it. */
  onUpdate?: () => void;
  /** Uploading or removing: the actions wait. */
  busy?: boolean;
}

// Intl rounds and groups the number for the reader's locale; the unit is a plain suffix, since Hermes on Android does
// not promise Intl's `unit` style.
const ONE_DECIMAL = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const WHOLE = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

// Formats a file size as "1.2 MB" or "340 KB".
function formatFileSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${ONE_DECIMAL.format(bytes / (1024 * 1024))} MB`
    : `${WHOLE.format(Math.max(1, bytes / 1024))} KB`;
}

/** One attached file of an application (A3b): what it is, how big, and what can be done with it. */
export function DocumentTile({ fileName, mimeType, sizeBytes, addedAt, onView, onRemove, onUpdate, busy = false }: DocumentTileProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useCommonText();
  const isImage = mimeType?.startsWith('image/') ?? false;
  const Icon = isImage ? ImageIcon : FileText;
  const kind = isImage ? t('document.photo') : mimeType === 'application/pdf' ? 'PDF' : t('document.file');
  const added = addedAt ? t('document.added', { date: formatDay(addedAt) }) : null;
  const meta = [kind, sizeBytes ? formatFileSize(sizeBytes) : null, added, busy ? t('document.working') : null].filter(Boolean).join(' · ');
  const viewButton = onView ? (
    <Button label={t('document.view')} variant="quiet" size="sm" fullWidth={false} disabled={busy} onPress={onView} accessibilityLabel={t('document.viewNamed', { name: fileName })} />
  ) : null;
  const summary = (
    <>
      <Icon color={theme.colors.ink2} size={theme.size.iconMd} strokeWidth={theme.size.iconStroke} />
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={1}>
          {fileName}
        </Text>
        <Text style={styles.meta}>{meta}</Text>
      </View>
    </>
  );
  if (onUpdate) {
    return (
      <View style={[styles.tile, styles.stacked]}>
        <View style={styles.summary}>{summary}</View>
        <View style={styles.actions}>
          {viewButton}
          <Button label={t('document.update')} variant="quiet" size="sm" fullWidth={false} disabled={busy} onPress={onUpdate} accessibilityLabel={t('document.updateNamed', { name: fileName })} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.tile}>
      {summary}
      {viewButton}
      {onRemove ? (
        <Button label={t('document.remove')} variant="quiet" size="sm" fullWidth={false} disabled={busy} onPress={onRemove} accessibilityLabel={t('document.removeNamed', { name: fileName })} />
      ) : null}
    </View>
  );
}

// Theme-based styles for the document tile.
function makeStyles({ colors, space, size, radius, borders, typography }: Theme) {
  return StyleSheet.create({
    tile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[3],
      minHeight: size.row,
      paddingHorizontal: space[3],
      borderWidth: borders.hairline,
      borderColor: colors.line,
      borderRadius: radius.md,
      backgroundColor: colors.surface,
    },
    stacked: { flexDirection: 'column', alignItems: 'stretch', gap: space[1], paddingTop: space[3], paddingBottom: space[1] },
    summary: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: space[2] },
    text: { flex: 1, gap: space[1] },
    name: { ...typography.body, color: colors.ink },
    meta: { ...typography.caption, color: colors.ink3 },
  });
}
