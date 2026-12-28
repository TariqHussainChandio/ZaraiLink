// Form to request a consultation from an expert: subject, crop, details and photos.
import { zodResolver } from '@hookform/resolvers/zod';
import { ImagePlus, ScanLine, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';
import {
  Banner,
  Button,
  ChipRow,
  ListGroup,
  ListRow,
  ListRowIcon,
  ScreenScaffold,
  SelectField,
  StickyActionBar,
  TextField,
  useSnackbar,
} from '../../components';
import { useRequestConsultation } from '../hooks/consultations';
import { useAuthStore } from '../../../state/authStore';
import { useFarms } from '../../../farmer';
import { useCrops } from '../../marketplace';
import { useExpertProfile, type ConsultationPriority } from '../../../expert';
import { useTheme, type Theme } from '../../../theme';
import { useConsultationsText, type ConsultationsText } from '../i18n/translations';
import { pickPhotos, type PickedPhoto } from '../../../utils/photoPicker';
import { CONSULTATIONS_ROUTES } from '../../constants/routes';
import type { ConsultationsScreenProps } from '../../../navigation/stacks/ConsultationsNavigator';
import { errorMessage } from '../../../utils/errorMessage';
import { cropLabel } from '../../constants/crops';

const MAX_PHOTOS = 4;

const PRIORITIES: ConsultationPriority[] = ['low', 'medium', 'high'];

// Builds the form's validation schema.
function buildRequestSchema(t: ConsultationsText) {
  return z.object({
    subject: z.string().min(3, t('request.enterSubject')),
    cropId: z.string().nullable(),
    problemDescription: z.string(),
    farmId: z.string().nullable(),
    priority: z.enum(['low', 'medium', 'high']),
  });
}

type RequestFormValues = z.infer<ReturnType<typeof buildRequestSchema>>;

/** Asks one expert for help. The words in "Describe the problem" are the person's own: a plant scan's description is
 * never put there (BR-13, FA-09); only its crop and photo come along, and both can be changed. */
export function RequestConsultationScreen({ route, navigation }: ConsultationsScreenProps<'RequestConsultation'>) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useConsultationsText();
  // The urgency chips, in the current language.
  const priorityOptions = useMemo(() => PRIORITIES.map(value => ({ value, label: t(`request.${value}`) })), [t]);
  const snackbar = useSnackbar();
  const { expertId, prefill } = route.params;
  const userId = useAuthStore(state => state.user?.id);
  const { data: crops = [] } = useCrops();
  const { data: farms = [] } = useFarms(!!userId);
  const { data: expertProfile } = useExpertProfile(expertId);
  // With a recorded case the expert already sees its photo through the case summary (RLS-checked), and the handoff's
  // link is a signed URL that expires after 10 minutes, so it is only previewed here, never fetched and re-uploaded.
  // Without a case (the scan failed before one was recorded) the photo is a local file and goes up as an attachment.
  const casePhotoUrl = prefill?.diseaseCaseId ? prefill.imageUrl : null;
  const [images, setImages] = useState<PickedPhoto[]>(
    !prefill?.diseaseCaseId && prefill?.imageUrl
      ? [
          {
            uri: prefill.imageUrl,
            fileName: 'disease-photo.jpg',
            mimeType: 'image/jpeg',
          },
        ]
      : [],
  );
  const [failure, setFailure] = useState<string | null>(null);
  const requestConsultation = useRequestConsultation(userId);

  const requestSchema = useMemo(() => buildRequestSchema(t), [t]);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RequestFormValues>({
    resolver: zodResolver(requestSchema),
    defaultValues: {
      subject: prefill?.subject ?? '',
      cropId: prefill?.cropId ?? null,
      problemDescription: '',
      farmId: null,
      priority: 'medium',
    },
  });

  // Photos add to the ones already chosen (the scan's photo included); a cancelled picker adds nothing.
  const addPhotos = async () => {
    const picked = await pickPhotos({
      selectionLimit: MAX_PHOTOS - images.length,
    });
    if (picked.length > 0) setImages(current => [...current, ...picked].slice(0, MAX_PHOTOS));
  };
  // Removes one attached photo.
  const removePhoto = (uri: string) => setImages(current => current.filter(image => image.uri !== uri));

  const expertName = expertProfile?.expert.profile?.full_name;

  // Sends the consultation request with its photos, then opens the case.
  const onSubmit = async (values: RequestFormValues) => {
    if (!userId) return;
    setFailure(null);
    try {
      const { consultation, photosFailed } = await requestConsultation.mutateAsync({
        input: {
          expertId,
          subject: values.subject,
          cropId: values.cropId,
          problemDescription: values.problemDescription,
          farmId: values.farmId,
          images: [],
          priority: values.priority,
          diseaseCaseId: prefill?.diseaseCaseId,
        },
        images,
      });
      // The request exists now. Say so, and open the case: from there the photos can be sent again, and nobody sends the
      // request twice for fear it was lost.
      snackbar.show(
        photosFailed
          ? t('request.sentNoPhotos')
          : expertName
            ? t('request.sentTo', { name: expertName })
            : t('request.sent'),
        undefined,
        photosFailed ? 'info' : undefined,
      );
      navigation.replace(CONSULTATIONS_ROUTES.ConsultationDetail, {
        consultationId: consultation.id,
      });
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  const sending = requestConsultation.isPending;

  return (
    <ScreenScaffold
      footer={
        <StickyActionBar>
          <Button label={t('request.send')} size="lg" loading={sending} onPress={handleSubmit(onSubmit)} />
        </StickyActionBar>
      }
    >
      {failure ? (
        <Banner tone="danger" title={t('request.failed')}>
          {failure}
        </Banner>
      ) : null}

      {prefill?.diseaseCaseId ? (
        // The AI report goes with the request so the expert assesses the same case (SRDS §34); it stays advisory (BR-13).
        <View style={styles.attached}>
          <ListGroup>
            <ListRow
              title={t('request.aiAttached')}
              meta={t('request.aiAttachedMeta')}
              leading={<ListRowIcon icon={ScanLine} />}
            />
          </ListGroup>
          {casePhotoUrl ? (
            <View style={styles.casePhotoRow}>
              <Image
                source={{ uri: casePhotoUrl }}
                style={styles.thumb}
                accessible
                accessibilityRole="image"
                accessibilityLabel={t('request.scanPhoto')}
              />
              <Text style={styles.casePhotoCaption}>{t('request.scanPhotoCaption')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <Controller
        control={control}
        name="subject"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('request.subject')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            error={errors.subject?.message}
          />
        )}
      />

      <Controller
        control={control}
        name="cropId"
        render={({ field: { onChange, value } }) => (
          <SelectField
            label={t('request.crop')}
            value={value}
            options={crops.map(c => ({ id: c.id, label: cropLabel(c.name) }))}
            onSelect={onChange}
          />
        )}
      />

      {farms.length > 0 ? (
        <Controller
          control={control}
          name="farmId"
          render={({ field: { onChange, value } }) => (
            <SelectField
              label={t('request.farm')}
              value={value}
              options={farms.map(f => ({ id: f.id, label: f.name }))}
              onSelect={onChange}
            />
          )}
        />
      ) : null}

      <Controller
        control={control}
        name="problemDescription"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('request.describe')}
            helper={t('request.describeHelper')}
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        )}
      />

      <View>
        <Text style={styles.label}>{t('request.urgency')}</Text>
        <Controller
          control={control}
          name="priority"
          render={({ field: { onChange, value } }) => (
            <ChipRow options={priorityOptions} value={value} onChange={onChange} wrap />
          )}
        />
      </View>

      <View>
        <Text style={styles.label}>{t('request.photos')}</Text>
        {images.length > 0 ? (
          <View style={styles.imageRow}>
            {images.map((image, index) => (
              <View key={image.uri} style={styles.thumbWrap}>
                <Image
                  source={{ uri: image.uri }}
                  style={styles.thumb}
                  accessibilityLabel={t('shared.photoOf', { number: index + 1, count: images.length })}
                />
                <Pressable
                  style={styles.remove}
                  onPress={() => removePhoto(image.uri)}
                  hitSlop={theme.components.hitSlop(theme.size.countBadge)}
                  accessibilityRole="button"
                  accessibilityLabel={t('shared.removePhoto', { number: index + 1 })}
                >
                  <X size={theme.size.iconSm} color={theme.colors.onAccent} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        {images.length < MAX_PHOTOS ? (
          <Button label={t('shared.addPhoto')} variant="secondary" icon={ImagePlus} fullWidth={false} onPress={addPhotos} />
        ) : null}
      </View>
    </ScreenScaffold>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, radius, typography, size }: Theme) {
  return StyleSheet.create({
    label: { ...typography.label, color: colors.ink, marginBottom: space[2] },
    attached: { gap: space[2] },
    casePhotoRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
    casePhotoCaption: { ...typography.caption, color: colors.ink2, flex: 1 },
    imageRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: space[3],
      marginBottom: space[3],
    },
    thumbWrap: { width: size.photoMd, height: size.photoMd },
    thumb: {
      width: size.photoMd,
      height: size.photoMd,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceSunken,
    },
    remove: {
      position: 'absolute',
      top: -space[1],
      right: -space[1],
      width: size.countBadge,
      height: size.countBadge,
      borderRadius: radius.pill,
      backgroundColor: colors.ink2,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}
