// Admin: edit one disease knowledge entry in English and Urdu, and mark each language reviewed (D21).
import { CircleCheck, Save } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Banner, Button, Card, ScreenState, Sheet, Skeleton, StatusBadge, TextField, useToast } from '../../common/components';
import { ADMIN_HOME_ROUTES } from '../../common/constants/routes';
import type { AdminScreenProps } from '../../navigation/stacks/AdminNavigator';
import { useTheme, type Theme } from '../../theme';
import { errorMessage } from '../../utils/errorMessage';
import { UrduTextField } from '../components/UrduTextField';
import {
  useDiseaseKnowledgeEntry,
  useReviewDiseaseKnowledge,
  useReviewDiseaseKnowledgeUrdu,
  useUpdateDiseaseKnowledge,
} from '../hooks/admin';
import { type AdminText, useAdminText } from '../i18n/translations';
import type { DiseaseKnowledgeEntry, DiseaseKnowledgeUpdate } from '../types/ai';

// The API's limits (backend/app/admin/schemas.py DiseaseKnowledgeUpdate), the same in both languages, checked here so
// the admin reads the fix.
const MAX_LINES = 30;
const MAX_LINE_LENGTH = 1000;
const MAX_CROP = 120;
const MAX_DISEASE = 200;
const MAX_ADVISORY = 4000;

type Lang = 'en' | 'ur';
type ListName = 'symptoms' | 'treatment' | 'precautions';
type TextName = 'crop' | 'disease' | 'advisory';
type Field = TextName | ListName;
/** The column of a field in one language: `advisory` or `advisory_ur`. */
type Column = Field | `${Field}_ur`;
type Draft = Record<Column, string>;
type Errors = Partial<Record<Column, string>>;

const TEXT_FIELDS: TextName[] = ['crop', 'disease', 'advisory'];
const LIST_FIELDS: ListName[] = ['symptoms', 'treatment', 'precautions'];
const LIMITS: Record<TextName, number> = { crop: MAX_CROP, disease: MAX_DISEASE, advisory: MAX_ADVISORY };

const column = (field: Field, lang: Lang): Column => (lang === 'en' ? field : `${field}_ur`);

const reviewedAt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// A list is edited as one item per line; blank lines are dropped.
const toLines = (text: string) =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);

// The stored value of one column, as text: a list one item per line, a missing Urdu value as empty.
function storedText(entry: DiseaseKnowledgeEntry, name: Column): string {
  const value = entry[name];
  if (Array.isArray(value)) return value.join('\n');
  return typeof value === 'string' ? value : '';
}

// Turns a stored entry into the editable form values, both languages.
const draftOf = (entry: DiseaseKnowledgeEntry): Draft => {
  const draft = {} as Draft;
  for (const field of [...TEXT_FIELDS, ...LIST_FIELDS]) {
    for (const lang of ['en', 'ur'] as const) draft[column(field, lang)] = storedText(entry, column(field, lang));
  }
  return draft;
};

/** Checks the form and returns an error message per invalid field. The English is required; the Urdu is optional (an
 * empty Urdu field is "not translated", and the farmer reads the English), but keeps the English limits. */
function validate(t: AdminText, draft: Draft): Errors {
  const errors: Errors = {};
  for (const lang of ['en', 'ur'] as const) {
    for (const field of TEXT_FIELDS) {
      const name = column(field, lang);
      const value = draft[name].trim();
      if (!value && lang === 'en') errors[name] = t(`knowledgeEdit.required.${field}`);
      else if (value.length > LIMITS[field]) errors[name] = t('knowledgeEdit.tooLong', { count: LIMITS[field] });
    }
    for (const field of LIST_FIELDS) {
      const name = column(field, lang);
      const lines = toLines(draft[name]);
      if (lines.length > MAX_LINES) errors[name] = t('knowledgeEdit.tooManyLines', { count: MAX_LINES });
      else if (lines.some(line => line.length > MAX_LINE_LENGTH)) errors[name] = t('knowledgeEdit.lineTooLong', { count: MAX_LINE_LENGTH });
    }
  }
  return errors;
}

/** Only what the admin changed goes to the server, so an untouched field is never rewritten and the other language's
 * review is never re-opened. An emptied Urdu text is sent as null and an emptied Urdu list as [], which clear it. */
function changesOf(entry: DiseaseKnowledgeEntry, draft: Draft): DiseaseKnowledgeUpdate {
  const changes: Record<string, string | string[] | null> = {};
  for (const lang of ['en', 'ur'] as const) {
    for (const field of TEXT_FIELDS) {
      const name = column(field, lang);
      const value = draft[name].trim();
      if (value !== storedText(entry, name)) changes[name] = lang === 'ur' && !value ? null : value;
    }
    for (const field of LIST_FIELDS) {
      const name = column(field, lang);
      const lines = toLines(draft[name]);
      if (lines.join('\n') !== storedText(entry, name)) changes[name] = lines;
    }
  }
  return changes as DiseaseKnowledgeUpdate;
}

// Whether a change touches one language's columns.
const touches = (changes: DiseaseKnowledgeUpdate, lang: Lang) =>
  Object.keys(changes).some(name => name.endsWith('_ur') === (lang === 'ur'));

/**
 * One disease knowledge entry (SRDS §37), in English and in Urdu side by side whatever the console's language (D21). Each
 * language is reviewed on its own: saving a change to a reviewed language sends that language back to pending review
 * (the other keeps its review), so changed text is never shown to farmers as reviewed. "Mark reviewed" records that a
 * qualified agronomist checked the English; "Mark Urdu reviewed" the Urdu, which needs an Urdu advisory to review. Every
 * write is audited by the database as "AI Configuration Changed" (BR-15).
 */
export function DiseaseKnowledgeEditScreen({ route }: AdminScreenProps<typeof ADMIN_HOME_ROUTES.DiseaseKnowledgeEdit>) {
  const { classLabel } = route.params;
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const query = useDiseaseKnowledgeEntry(classLabel);
  const update = useUpdateDiseaseKnowledge();
  const review = useReviewDiseaseKnowledge();
  const reviewUrdu = useReviewDiseaseKnowledgeUrdu();
  const toast = useToast();
  const entry = query.data;
  const [source, setSource] = useState<DiseaseKnowledgeEntry | undefined>(entry);
  const [draft, setDraft] = useState<Draft | null>(() => (entry ? draftOf(entry) : null));
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Lang | null>(null);

  // The form starts from the server's copy, and again after each save or review returns the new one. Adjusted during
  // render, not in an effect, so the form never draws once with the old copy.
  if (entry && entry !== source) {
    setSource(entry);
    setDraft(draftOf(entry));
  }

  if (!entry || !draft) {
    return (
      <ScreenState
        query={query}
        errorTitle={t('knowledgeEdit.failed')}
        skeleton={
          <View style={styles.content}>
            <Skeleton style={styles.skeletonCard} />
            <Skeleton style={styles.skeletonField} />
            <Skeleton style={styles.skeletonField} />
            <Skeleton style={styles.skeletonField} />
          </View>
        }
        empty={{ title: t('knowledgeEdit.notFound'), description: t('knowledgeEdit.notFoundHint') }}
      />
    );
  }

  const changes = changesOf(entry, draft);
  const dirty = Object.keys(changes).length > 0;
  const status: Record<Lang, 'pending_review' | 'reviewed'> = {
    en: entry.review_status,
    ur: entry.review_status_ur ?? 'pending_review',
  };
  const busy = update.isPending || review.isPending || reviewUrdu.isPending;
  // The Urdu review signs off Urdu advice that exists on the server (the API refuses it otherwise).
  const hasUrduAdvice = !!entry.advisory_ur?.trim();
  const canReview: Record<Lang, boolean> = {
    en: status.en === 'pending_review',
    ur: status.ur === 'pending_review' && hasUrduAdvice,
  };

  // Returns a change handler for one form field.
  const set = (name: Column) => (value: string) => {
    setDraft(current => (current ? { ...current, [name]: value } : current));
    setErrors(current => ({ ...current, [name]: undefined }));
  };

  // Validates and saves only the changed fields, both languages in one request.
  const save = async () => {
    const found = validate(t, draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setFailure(null);
    const reopened = (['en', 'ur'] as const).filter(lang => status[lang] === 'reviewed' && touches(changes, lang));
    try {
      await update.mutateAsync({ classLabel, changes });
      toast.success(
        reopened.length === 2
          ? t('knowledgeEdit.savedBothReopened')
          : reopened.length === 1
            ? t(`knowledgeEdit.savedReopened.${reopened[0]}`)
            : t('knowledgeEdit.saved'),
      );
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  // Marks one language of the entry as reviewed by this admin.
  const markReviewed = async (lang: Lang) => {
    setConfirming(null);
    setFailure(null);
    try {
      await (lang === 'en' ? review : reviewUrdu).mutateAsync(classLabel);
      toast.success(t(`knowledgeEdit.markedReviewed.${lang}`));
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  // One language's fields, its review state and its review button.
  const section = (lang: Lang) => {
    const Input = lang === 'en' ? TextField : UrduTextField;
    // Each language's labels say which it is, so the two forms never share a label.
    const label = (field: Field) => t(`knowledgeEdit.field.${lang}.${field}`);
    return (
      <Card>
        <View style={styles.header}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            {t(`knowledgeEdit.section.${lang}`)}
          </Text>
          <StatusBadge kind="knowledge" status={status[lang]} size="sm" />
        </View>
        {lang === 'en' && entry.reviewed_at ? (
          <Text style={styles.meta}>{t('knowledgeEdit.reviewedOn', { day: reviewedAt.format(new Date(entry.reviewed_at)) })}</Text>
        ) : null}
        {status[lang] === 'reviewed' ? <Banner tone="info">{t(`knowledgeEdit.reopenNote.${lang}`)}</Banner> : null}
        {lang === 'ur' && !hasUrduAdvice ? <Banner tone="warning">{t('knowledgeEdit.noUrduAdvice')}</Banner> : null}
        <View style={styles.fields}>
          <Input label={label('crop')} value={draft[column('crop', lang)]} onChangeText={set(column('crop', lang))} error={errors[column('crop', lang)]} />
          <Input
            label={label('disease')}
            value={draft[column('disease', lang)]}
            onChangeText={set(column('disease', lang))}
            error={errors[column('disease', lang)]}
          />
          {LIST_FIELDS.map(field => (
            <Input
              key={field}
              label={label(field)}
              helper={t('knowledgeEdit.onePerLine')}
              optional
              multiline
              value={draft[column(field, lang)]}
              onChangeText={set(column(field, lang))}
              error={errors[column(field, lang)]}
            />
          ))}
          <Input
            label={label('advisory')}
            multiline
            value={draft[column('advisory', lang)]}
            onChangeText={set(column('advisory', lang))}
            error={errors[column('advisory', lang)]}
          />
        </View>
        {canReview[lang] ? (
          <Button
            label={t(`knowledgeEdit.markReviewed.${lang}`)}
            icon={CircleCheck}
            variant="secondary"
            // A review covers the text the server holds, so unsaved edits are saved first.
            disabled={dirty || busy}
            loading={(lang === 'en' ? review : reviewUrdu).isPending}
            onPress={() => setConfirming(lang)}
          />
        ) : null}
      </Card>
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Card>
        <Text style={styles.label}>{entry.class_label}</Text>
        <Text style={styles.meta}>{entry.is_healthy ? t('knowledgeEdit.healthyClass') : t('knowledgeEdit.diseaseClass')}</Text>
      </Card>

      {section('en')}
      {section('ur')}

      {/* A refusal (a limit, or the server's) stays on screen next to the form it concerns. */}
      {failure ? <Banner tone="danger">{failure}</Banner> : null}

      <Button label={t('knowledgeEdit.save')} icon={Save} onPress={save} disabled={!dirty || review.isPending || reviewUrdu.isPending} loading={update.isPending} />
      {dirty && (canReview.en || canReview.ur) ? <Text style={styles.meta}>{t('knowledgeEdit.saveFirst')}</Text> : null}

      <Sheet
        visible={confirming !== null}
        onClose={() => setConfirming(null)}
        title={confirming ? t(`knowledgeEdit.markReviewed.${confirming}`) : undefined}
      >
        <View style={styles.sheet}>
          <Text style={styles.body}>{confirming ? t(`knowledgeEdit.confirmBody.${confirming}`) : null}</Text>
          <Button label={t('knowledgeEdit.confirmReview')} icon={CircleCheck} onPress={() => confirming && markReviewed(confirming)} />
          <Button label={t('knowledgeEdit.cancel')} variant="quiet" onPress={() => setConfirming(null)} />
        </View>
      </Sheet>
    </ScrollView>
  );
}

// Builds the screen's styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.ground },
    content: { padding: space[4], gap: space[3] },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
    sectionTitle: { ...typography.bodyStrong, color: colors.ink, flexShrink: 1 },
    fields: { marginTop: space[3] },
    label: { ...typography.code, color: colors.ink, flexShrink: 1 },
    meta: { ...typography.caption, color: colors.ink2, marginTop: space[1] },
    body: { ...typography.body, color: colors.ink },
    sheet: { gap: space[3] },
    skeletonCard: { height: space[12] * 2 },
    skeletonField: { height: space[12] },
  });
}
