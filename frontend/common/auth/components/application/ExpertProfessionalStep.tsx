// Expert application step: qualifications, experience, institution and specializations form.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';
import { Banner, Chip, LocationPicker, TextField } from '../../../components';
import { SPECIALIZATION_LABELS } from '../../../constants/labels';
import { COUNTRY } from '../../../constants/locations';
import { useOwnExpertProfile, useSaveExpertProfile, type ExpertSpecialization } from '../../../../expert';
import { useTheme, type Theme } from '../../../../theme';
import { errorMessage } from '../../../../utils/errorMessage';
import { ChoiceGroup } from '../ChoiceGroup';
import { FormErrorSummary } from '../FormErrorSummary';
import { FormSkeleton, StepActions, StepLoadFailure } from './StepParts';
import { type AuthText, useAuthText } from '../../i18n/translations';

const SPECIALIZATIONS = Object.keys(SPECIALIZATION_LABELS) as ExpertSpecialization[];

// What SRDS §10 asks of an expert; submit_application() requires the qualifications, the years, the institution and a
// specialization before an application reaches the queue. Built at render time from `t` (D21).
function makeSchema(t: AuthText) {
  return z.object({
    qualifications: z.string().trim().min(2, t('expertStep.qualificationsRequired')),
    degree: z.string().trim().min(2, t('expertStep.degreeRequired')),
    experience: z.string().trim(),
    yearsExperience: z
      .string()
      .trim()
      .regex(/^\d{1,2}$/, t('expertStep.yearsRequired')),
    institutionAffiliation: z.string().trim().min(2, t('expertStep.institutionRequired')).max(200),
    professionalDescription: z.string().trim(),
    contact: z.string().trim(),
    province: z.string().nullable(),
    city: z.string().nullable(),
  });
}

type Values = z.infer<ReturnType<typeof makeSchema>>;

/** The expert's professional details (SRDS §10): the second step of their application, and, once approved, the expert's
 * professional profile (the same form, so one set of labels and one set of rules). */
export function ExpertProfessionalStep({
  onDone,
  onBack,
  submitLabel,
}: {
  onDone: () => void;
  /** Present when another step comes before this one. */
  onBack?: () => void;
  /** "Save and continue" when left out. */
  submitLabel?: string;
}) {
  const theme = useTheme();
  const t = useAuthText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const saved = useOwnExpertProfile(true);
  const save = useSaveExpertProfile();
  const [specializations, setSpecializations] = useState<ExpertSpecialization[]>([]);
  const [specializationError, setSpecializationError] = useState(false);
  const schema = useMemo(() => makeSchema(t), [t]);
  const specializationMessage = t('expertStep.specializationRequired');
  const {
    control,
    handleSubmit,
    reset,
    setFocus,
    setValue,
    watch,
    formState: { errors, submitCount },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      qualifications: '',
      degree: '',
      experience: '',
      yearsExperience: '',
      institutionAffiliation: '',
      professionalDescription: '',
      contact: '',
      province: null,
      city: null,
    },
  });

  const filled = useRef(false);
  const profile = saved.data;
  useEffect(() => {
    if (!profile || filled.current) return;
    filled.current = true;
    setSpecializations(profile.expert_specializations.map(s => s.specialization));
    reset({
      qualifications: profile.qualifications ?? '',
      degree: profile.degree ?? '',
      experience: profile.experience ?? '',
      yearsExperience: profile.years_experience === null ? '' : String(profile.years_experience),
      institutionAffiliation: profile.institution_affiliation ?? '',
      professionalDescription: profile.professional_description ?? '',
      contact: profile.contact ?? '',
      province: profile.location?.province ?? null,
      city: profile.location?.city ?? null,
    });
  }, [profile, reset]);

  // Adds or removes one specialization from the selection.
  const toggle = (specialization: ExpertSpecialization) => {
    setSpecializationError(false);
    setSpecializations(current =>
      current.includes(specialization) ? current.filter(s => s !== specialization) : [...current, specialization],
    );
  };

  // Checks a specialization is chosen, then saves the expert profile through the API.
  const onSubmit = async (values: Values) => {
    if (specializations.length === 0) {
      setSpecializationError(true);
      return;
    }
    const { yearsExperience, institutionAffiliation, province, city, ...rest } = values;
    // A refusal is shown from the mutation's own error; the step stays open.
    const input = {
      ...rest,
      // The place is saved only when a province or city was given; the country is always Pakistan.
      country: province || city ? COUNTRY : null,
      province,
      city,
      specializations,
      yearsExperience: Number(yearsExperience),
      institutionAffiliation,
    };
    // `exists` is known: a failed load stopped the form below, so "no application yet" is never guessed from an error.
    const stored = await save.mutateAsync({ input, exists: !!profile }).then(() => true, () => false);
    if (stored) onDone();
  };

  if (saved.isPending) return <FormSkeleton />;
  if (saved.isError) return <StepLoadFailure error={saved.error} onRetry={() => saved.refetch()} />;

  // Draws one text field wired to the form, so each field below is one short call.
  const field = (name: keyof Values, label: string, extra: Partial<React.ComponentProps<typeof TextField>> = {}) => (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, onChange, onBlur, value } }) => (
        <TextField
          ref={ref}
          label={label}
          value={value ?? ''}
          onChangeText={onChange}
          onBlur={onBlur}
          error={errors[name]?.message}
          {...extra}
        />
      )}
    />
  );

  return (
    <View style={styles.form}>
      <View>
        {field('qualifications', t('expertStep.qualifications'), {
          placeholder: t('expertStep.qualificationsPlaceholder'),
          returnKeyType: 'next',
          onSubmitEditing: () => setFocus('degree'),
        })}
        {field('degree', t('expertStep.degree'), { returnKeyType: 'next', onSubmitEditing: () => setFocus('yearsExperience') })}
        {field('yearsExperience', t('expertStep.years'), {
          keyboardType: 'number-pad',
          returnKeyType: 'next',
          onSubmitEditing: () => setFocus('institutionAffiliation'),
        })}
        {field('institutionAffiliation', t('expertStep.institution'), { placeholder: t('expertStep.institutionPlaceholder') })}
        {field('experience', t('expertStep.experience'), { optional: true, multiline: true })}
        {field('professionalDescription', t('expertStep.about'), { optional: true, multiline: true, numberOfLines: 4 })}
        {field('contact', t('expertStep.contact'), { optional: true, keyboardType: 'phone-pad', autoComplete: 'tel' })}
        <LocationPicker
          province={watch('province')}
          city={watch('city')}
          onProvinceChange={value => setValue('province', value)}
          onCityChange={value => setValue('city', value)}
        />
        <ChoiceGroup label={t('expertStep.specializations')} error={specializationError ? specializationMessage : undefined}>
          {SPECIALIZATIONS.map(id => (
            <Chip key={id} label={SPECIALIZATION_LABELS[id]} selected={specializations.includes(id)} onPress={() => toggle(id)} />
          ))}
        </ChoiceGroup>
      </View>
      <FormErrorSummary errors={errors} submitted={submitCount > 0} extra={[specializationError ? specializationMessage : undefined]} />
      {save.error ? <Banner tone="danger">{errorMessage(save.error)}</Banner> : null}
      <StepActions onBack={onBack} primaryLabel={submitLabel ?? t('common.saveAndContinue')} loading={save.isPending} onPrimary={handleSubmit(onSubmit)} />
    </View>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({
    form: { gap: space[4] },
  });
}
