// Admin: manage reference lists (currencies and units), each name in English and in Urdu (D21).
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useMemo, useState } from 'react';
import { Banner, Button, ChipRow, ListGroup, ListRow, QueryState, ScreenScaffold, Sheet, StickyActionBar, TextField } from '../../common/components';
import { useDeleteRefDataRow, useRefDataRows, useSaveRefDataRow, type RefDataTable } from '../../common/reference-data';
import { errorMessage } from '../../utils/errorMessage';
import { AdminActionSheet, type AdminAction } from '../components/AdminActionSheet';
import { UrduTextField } from '../components/UrduTextField';
import { useAdminText } from '../i18n/translations';

type Row = Record<string, unknown> & { id: string };

interface FieldConfig {
  key: string;
  /** Set for the Urdu column of a bilingual row (D21): optional, typed right to left, sent as null when empty. */
  urdu?: boolean;
}

interface TableConfig {
  fields: FieldConfig[];
  renderLabel: (row: Row) => string;
  renderSubtitle?: (row: Row) => string;
}

// The API's limit on an Urdu name (reference-data UrduName, backend/app/common/reference_data/schemas.py).
const MAX_URDU = 120;

// A field's label and placeholder are keys under referenceData.<table>.field.<key>; each table's sentences have their own
// keys too, since "a currency" and "a unit" are not built from one word in Urdu (AD-15: never sliced from a plural).
const TABLES: Record<RefDataTable, TableConfig> = {
  currencies: {
    // D21: the currency's Urdu name, raw from the admin row read (CurrencyRow.name_ur), beside the English one. The
    // symbol has no Urdu form: "Rs" reads the same in both languages (plan-localization §4).
    fields: [{ key: 'code' }, { key: 'symbol' }, { key: 'name' }, { key: 'name_ur', urdu: true }],
    renderLabel: r => `${String(r.code)} — ${String(r.name)}`,
    renderSubtitle: r => (typeof r.name_ur === 'string' ? r.name_ur : ''),
  },
  units: {
    // D21: the unit's Urdu name, raw from the admin row read (UnitRow.label_ur), beside the English one.
    fields: [{ key: 'code' }, { key: 'label' }, { key: 'label_ur', urdu: true }, { key: 'applies_to' }],
    renderLabel: r => String(r.label),
    renderSubtitle: r => [r.label_ur, r.applies_to].filter(value => typeof value === 'string' && value).join(' · '),
  },
};

const TABLE_NAMES: RefDataTable[] = ['currencies', 'units'];

/** The lists the app offers as choices: currencies and units (SRDS §8). Every change is audited by the API (BR-15), the
 * Urdu names too. */
export function ReferenceDataScreen() {
  const t = useAdminText();
  const [table, setTable] = useState<RefDataTable>('currencies');
  const query = useRefDataRows(table);
  const { refetch } = query;
  const rows = useMemo(() => (query.data ?? []) as Row[], [query.data]);
  const saveRow = useSaveRefDataRow(table);
  const removeRow = useDeleteRefDataRow(table);
  const config = TABLES[table];
  const tableOptions = TABLE_NAMES.map(value => ({ value, label: t(`referenceData.${value}.plural`) }));
  // One sentence of the current table: `say('add')` is "Add a unit".
  const say = (key: string, options: Record<string, unknown> = {}) => t(`referenceData.${table}.${key}`, options);
  const fieldText = (field: FieldConfig, part: 'label' | 'placeholder') => say(`field.${field.key}.${part}`);
  const [selected, setSelected] = useState<Row | null>(null);
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [action, setAction] = useState<AdminAction | null>(null);

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  // Opens the editor for a new row or an existing one, filled from the raw row (the Urdu name untranslated).
  const openEditor = (row: Row | 'new') => {
    const initial: Record<string, string> = {};
    for (const field of config.fields) initial[field.key] = row === 'new' ? '' : String(row[field.key] ?? '');
    setSelected(null);
    setForm(initial);
    setErrors({});
    setFailure(null);
    setEditing(row);
  };

  // Saves the row being edited. Every English field is needed; the Urdu one is not (empty falls back to English).
  const save = async () => {
    const missing: Record<string, string> = {};
    for (const field of config.fields) {
      if (!field.urdu && !form[field.key]?.trim()) missing[field.key] = say(`field.${field.key}.required`);
    }
    setErrors(missing);
    if (Object.keys(missing).length > 0) return;
    setFailure(null);
    setSaving(true);
    try {
      const payload: Record<string, unknown> = Object.fromEntries(
        config.fields.map(field => {
          const value = (form[field.key] ?? '').trim();
          return [field.key, field.urdu && !value ? null : value];
        }),
      );
      await saveRow.mutateAsync({ id: editing && editing !== 'new' ? editing.id : undefined, row: payload });
      setEditing(null);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  // Asks the admin to confirm deleting a row.
  const askDelete = (row: Row) => {
    const label = config.renderLabel(row);
    setSelected(null);
    setAction({
      title: t('referenceData.deleteTitle', { label }),
      message: say('deleteMessage', { label }),
      confirmLabel: say('delete'),
      destructive: true,
      run: () => removeRow.mutateAsync(row.id),
      done: t('referenceData.deleted', { label }),
    });
  };

  return (
    <>
      <ScreenScaffold
        onRefresh={() => refetch()}
        refreshing={query.isRefetching}
        footer={
          <StickyActionBar>
            <Button label={say('addA')} size="lg" onPress={() => openEditor('new')} />
          </StickyActionBar>
        }
      >
        <ChipRow options={tableOptions} value={table} onChange={setTable} />
        <QueryState
          query={query}
          failureTitle={say('failed')}
          isEmpty={rows.length === 0}
          empty={{ title: say('emptyTitle'), description: say('emptyHint') }}
        >
          <ListGroup>
            {rows.map(row => (
              <ListRow key={row.id} title={config.renderLabel(row)} meta={config.renderSubtitle?.(row) || undefined} onPress={() => setSelected(row)} />
            ))}
          </ListGroup>
        </QueryState>
      </ScreenScaffold>

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title={selected ? config.renderLabel(selected) : say('plural')}>
        <ListGroup>
          <ListRow title={say('edit')} onPress={() => selected && openEditor(selected)} />
          <ListRow title={say('delete')} onPress={() => selected && askDelete(selected)} />
        </ListGroup>
      </Sheet>

      <Sheet
        visible={editing !== null}
        onClose={() => !saving && setEditing(null)}
        title={editing === 'new' ? say('new') : say('edit')}
        footer={<Button label={editing === 'new' ? say('add') : say('save')} size="lg" loading={saving} onPress={save} />}
      >
        {config.fields.map(field => {
          const Input = field.urdu ? UrduTextField : TextField;
          return (
            <Input
              key={field.key}
              label={fieldText(field, 'label')}
              placeholder={fieldText(field, 'placeholder')}
              helper={field.urdu ? t('referenceData.urduHelper') : undefined}
              value={form[field.key] ?? ''}
              onChangeText={text => setForm(prev => ({ ...prev, [field.key]: text }))}
              error={errors[field.key]}
              editable={!saving}
              autoCapitalize="none"
              maxLength={field.urdu ? MAX_URDU : undefined}
            />
          );
        })}
        {failure ? (
          <Banner tone="danger" title={say('saveFailed')}>
            {failure}
          </Banner>
        ) : null}
      </Sheet>

      <AdminActionSheet action={action} onClose={() => setAction(null)} />
    </>
  );
}
