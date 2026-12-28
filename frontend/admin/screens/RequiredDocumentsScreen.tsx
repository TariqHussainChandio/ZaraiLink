// Admin: the documents dealers and experts must upload when they apply, named in English and in Urdu (D21).
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Badge,
  Banner,
  Button,
  type ChipOption,
  ChipRow,
  ListGroup,
  ListRow,
  QueryState,
  ScreenScaffold,
  Sheet,
  StickyActionBar,
  TextField,
} from '../../common/components';
import { useTheme, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { AdminActionSheet, type AdminAction } from '../components/AdminActionSheet';
import { UrduTextField } from '../components/UrduTextField';
import { useAllRequiredDocuments, useSaveRequiredDocument } from '../hooks/admin';
import { useAdminText } from '../i18n/translations';
import type { AdminRequiredDocument as RequiredDocument } from '../types/requiredDocuments';

type Role = 'dealer' | 'expert';
type Need = 'required' | 'optional';
const ROLES: Role[] = ['dealer', 'expert'];
const NEEDS: Need[] = ['required', 'optional'];
// The API's limits (RequiredDocumentInput, backend/app/admin/schemas.py; the C1 checks): the Urdu label, when given,
// 2 to 120 characters; the Urdu description up to 500.
const MAX_LABEL_UR = 120;
const MAX_DESCRIPTION_UR = 500;

// The stable machine name of a new entry, from its label: "Tax certificate" becomes "tax_certificate".
function codeFrom(label: string): string {
  const code = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50);
  return /^[a-z]/.test(code) ? code : `doc_${code}`.slice(0, 50);
}

/**
 * The documents dealers and experts are asked for (SRDS §7: "the exact required documents should be configurable").
 * An entry is never deleted, only retired, because sent documents point at it; every change is audited by the database
 * (BR-15). The API stores no reason for a change, so none is asked.
 */
export function RequiredDocumentsScreen() {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const roleOptions: ChipOption<Role>[] = ROLES.map(value => ({ value, label: t(`requiredDocuments.roles.${value}`) }));
  const needOptions: ChipOption<Need>[] = NEEDS.map(value => ({ value, label: t(`requiredDocuments.${value}`) }));
  const query = useAllRequiredDocuments();
  const { data = [], refetch } = query;
  const save = useSaveRequiredDocument();
  const [role, setRole] = useState<Role>('dealer');
  const [selected, setSelected] = useState<RequiredDocument | null>(null);
  const [editing, setEditing] = useState<RequiredDocument | 'new' | null>(null);
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [labelUr, setLabelUr] = useState('');
  const [descriptionUr, setDescriptionUr] = useState('');
  const [need, setNeed] = useState<Need>('required');
  const [labelError, setLabelError] = useState<string | undefined>(undefined);
  const [labelUrError, setLabelUrError] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [action, setAction] = useState<AdminAction | null>(null);

  // Active entries first, in the order applicants see them; retired ones after, kept for the documents that use them.
  const shown = data
    .filter(d => d.role === role)
    .sort((a, b) => Number(b.active) - Number(a.active) || a.sort_order - b.sort_order);

  // Opens the editor for a new document entry or an existing one.
  const openEditor = (document: RequiredDocument | 'new') => {
    setSelected(null);
    setLabel(document === 'new' ? '' : document.label);
    setDescription(document === 'new' ? '' : document.description ?? '');
    // Filled from the raw Urdu (the admin read is never translated), so an empty field means "not translated".
    setLabelUr(document === 'new' ? '' : document.label_ur ?? '');
    setDescriptionUr(document === 'new' ? '' : document.description_ur ?? '');
    setNeed(document === 'new' || document.is_required ? 'required' : 'optional');
    setLabelError(undefined);
    setLabelUrError(undefined);
    setFailure(null);
    setEditing(document);
  };

  // Validates and saves the document entry being edited.
  const submitEditor = async () => {
    const trimmed = label.trim();
    const trimmedUr = labelUr.trim();
    const nameMissing = trimmed.length < 2;
    // The Urdu name is optional, but one letter is not a name (required_documents_label_ur_check).
    const urduTooShort = trimmedUr.length === 1;
    setLabelError(nameMissing ? t('requiredDocuments.nameRequired') : undefined);
    setLabelUrError(urduTooShort ? t('requiredDocuments.nameUrTooShort') : undefined);
    if (nameMissing || urduTooShort) return;
    const target = editing;
    // An empty Urdu value is sent as null: "not translated", so applicants reading Urdu see the English.
    const common = {
      label: trimmed,
      description: description.trim() || null,
      label_ur: trimmedUr || null,
      description_ur: descriptionUr.trim() || null,
      is_required: need === 'required',
    };
    setSaving(true);
    setFailure(null);
    try {
      await (target === 'new'
        ? save.mutateAsync({
            input: { ...common, role, code: codeFrom(trimmed), sort_order: Math.max(0, ...shown.map(d => d.sort_order)) + 10 },
          })
        : save.mutateAsync({ id: target?.id, changes: common }));
      setEditing(null);
    } catch (err) {
      setFailure(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // Asks the admin to confirm retiring a document entry.
  const askRetire = (document: RequiredDocument) => {
    const retiring = document.active;
    setSelected(null);
    setAction(
      retiring
        ? {
            title: t('requiredDocuments.retireTitle', { name: document.label }),
            message: t('requiredDocuments.retireMessage', { name: document.label }),
            confirmLabel: t('requiredDocuments.retire', { name: document.label }),
            destructive: true,
            run: () => save.mutateAsync({ id: document.id, changes: { active: false } }),
            done: t('requiredDocuments.retired', { name: document.label }),
            undo: () => save.mutateAsync({ id: document.id, changes: { active: true } }),
          }
        : {
            title: t('requiredDocuments.reviveTitle', { name: document.label }),
            message: t('requiredDocuments.reviveMessage', { name: document.label }),
            confirmLabel: t('requiredDocuments.revive', { name: document.label }),
            run: () => save.mutateAsync({ id: document.id, changes: { active: true } }),
            done: t('requiredDocuments.revived', { name: document.label }),
            undo: () => save.mutateAsync({ id: document.id, changes: { active: false } }),
          },
    );
  };

  return (
    <>
      <ScreenScaffold
        onRefresh={() => refetch()}
        refreshing={query.isRefetching}
        footer={
          <StickyActionBar>
            <Button label={t('requiredDocuments.add')} size="lg" onPress={() => openEditor('new')} />
          </StickyActionBar>
        }
      >
        <ChipRow options={roleOptions} value={role} onChange={setRole} />
        <Text style={styles.intro}>
          {t('requiredDocuments.intro')}
        </Text>
        <QueryState
          query={query}
          failureTitle={t('requiredDocuments.failed')}
          isEmpty={shown.length === 0}
          empty={{ title: t('requiredDocuments.emptyTitle'), description: t('requiredDocuments.emptyHint') }}
        >
          <ListGroup>
            {shown.map(document => (
              <ListRow
                key={document.id}
                title={document.label}
                // D21: the Urdu name under the English, or a note that it is not translated yet. The English description
                // goes first: a line that opens in Urdu is laid out right to left, which threw its full stop to the start.
                meta={[document.description, document.label_ur ?? t('requiredDocuments.noUrdu')].filter(Boolean).join(' · ')}
                status={
                  <Badge
                    label={t(`requiredDocuments.${!document.active ? 'retiredBadge' : document.is_required ? 'required' : 'optional'}`)}
                    tone={!document.active ? 'neutral' : document.is_required ? 'info' : 'neutral'}
                    size="sm"
                  />
                }
                onPress={() => setSelected(document)}
              />
            ))}
          </ListGroup>
        </QueryState>
      </ScreenScaffold>

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title={selected?.label ?? t('requiredDocuments.document')}>
        <ListGroup>
          <ListRow title={t('requiredDocuments.edit')} onPress={() => selected && openEditor(selected)} />
          <ListRow
            title={
              selected?.active
                ? t('requiredDocuments.retire', { name: selected.label })
                : t('requiredDocuments.revive', { name: selected?.label ?? t('requiredDocuments.it') })
            }
            onPress={() => selected && askRetire(selected)}
          />
        </ListGroup>
      </Sheet>

      <Sheet
        visible={editing !== null}
        onClose={() => !saving && setEditing(null)}
        title={editing === 'new' ? t('requiredDocuments.add') : t('requiredDocuments.edit')}
        footer={<Button label={t('requiredDocuments.save')} size="lg" loading={saving} onPress={submitEditor} />}
      >
        <View style={styles.sheet}>
          <TextField label={t('requiredDocuments.name')} value={label} onChangeText={setLabel} error={labelError} editable={!saving} />
          <TextField
            label={t('requiredDocuments.description')}
            optional
            value={description}
            onChangeText={setDescription}
            multiline
            editable={!saving}
          />
          <UrduTextField
            label={t('requiredDocuments.nameUr')}
            helper={t('requiredDocuments.urduHelper')}
            value={labelUr}
            onChangeText={setLabelUr}
            error={labelUrError}
            maxLength={MAX_LABEL_UR}
            editable={!saving}
          />
          <UrduTextField
            label={t('requiredDocuments.descriptionUr')}
            value={descriptionUr}
            onChangeText={setDescriptionUr}
            maxLength={MAX_DESCRIPTION_UR}
            multiline
            editable={!saving}
          />
          <ChipRow options={needOptions} value={need} onChange={setNeed} />
          {failure ? (
            <Banner tone="danger" title={t('requiredDocuments.saveFailed')}>
              {failure}
            </Banner>
          ) : null}
        </View>
      </Sheet>

      <AdminActionSheet action={action} onClose={() => setAction(null)} />
    </>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    intro: { ...typography.body, color: colors.ink2, marginBottom: space[3] },
    sheet: { gap: space[3] },
  });
}
