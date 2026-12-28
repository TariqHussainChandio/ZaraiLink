// Edit profile screen: name, phone, location and profile photo.
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';
import { Avatar, Banner, Button, StickyActionBar, TextField, LocationPicker, PhoneInput, ScreenScaffold, isValidE164, useSnackbar } from '../../components';
import { FormErrorSummary } from '../../auth';
import { COUNTRY } from '../../constants/locations';
import { digitsOnly } from '../../marketplace';
import { useFarmerProfile, useUpdateProfile, useUploadAvatar, useUpsertFarmerProfile } from '../hooks/profile';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import { pickFromLibrary, type PickedPhoto } from '../../../utils/photoPicker';
import type { ProfileScreenProps } from '../../../navigation/stacks/ProfileNavigator';
import { errorMessage } from '../../../utils/errorMessage';
import { personNameSchema } from '../../validation/personName';
import { type ProfileText, useProfileText } from '../i18n/translations';

// The server's limit (profiles.delivery_charge).
const MAX_DELIVERY_CHARGE = 100_000;

// Builds the form rules for the edit profile fields, at render time from `t` (D21).
function makeEditProfileSchema(t: ProfileText) {
  return z.object({
    fullName: personNameSchema,
    phone: z
      .string()
      .nullable()
      .refine(value => !value || isValidE164(value), t('editProfile.phoneInvalid')),
    province: z.string(),
    city: z.string(),
    village: z.string(),
    street: z.string(),
    // Farmer-only (§8.1); left blank/unused for other roles and only persisted for farmers.
    experience: z.string(),
    agriculturalInfo: z.string(),
    // Sellers only (BR-09, D23): what one delivered order costs, in whole rupees; empty is free delivery.
    deliveryCharge: z.string().refine(value => Number(value) <= MAX_DELIVERY_CHARGE, t('editProfile.deliveryChargeMax')),
  });
}

type EditProfileFormValues = z.infer<ReturnType<typeof makeEditProfileSchema>>;

// Profile form filled from the saved profile; saves through the API.
export function EditProfileScreen({ navigation }: ProfileScreenProps<'EditProfile'>) {
  const theme = useTheme();
  const t = useProfileText();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const snackbar = useSnackbar();
  const { mutateAsync: updateProfile } = useUpdateProfile();
  const { mutateAsync: uploadAvatar } = useUploadAvatar();
  const { mutateAsync: upsertFarmerProfile } = useUpsertFarmerProfile();
  const editProfileSchema = useMemo(() => makeEditProfileSchema(t), [t]);
  const userId = useAuthStore(state => state.user?.id);
  const profile = useAuthStore(state => state.profile);
  const refreshProfile = useAuthStore(state => state.refreshProfile);
  const [avatarUri, setAvatarUri] = useState<string | null>(profile?.avatar_url ?? null);
  const [pickedAvatar, setPickedAvatar] = useState<PickedPhoto | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    setFocus,
    watch,
    setValue,
    formState: { errors, submitCount },
  } = useForm<EditProfileFormValues>({
    // D20: the name rule shows as it is typed, as on sign-up.
    mode: 'onChange',
    resolver: zodResolver(editProfileSchema),
    defaultValues: {
      fullName: profile?.full_name || '',
      phone: profile?.phone ?? null,
      province: profile?.province ?? '',
      city: profile?.city ?? '',
      village: profile?.village ?? '',
      street: profile?.street ?? '',
      experience: '',
      agriculturalInfo: '',
      deliveryCharge: profile?.delivery_charge ? String(profile.delivery_charge) : '',
    },
  });

  // The farmer-only fields arrive after the rest of the form; fill them once, without touching what was typed.
  const { data: farmerProfile } = useFarmerProfile(!!userId && profile?.role === 'farmer');
  const farmerFieldsFilled = useRef(false);
  useEffect(() => {
    if (!farmerProfile || farmerFieldsFilled.current) return;
    farmerFieldsFilled.current = true;
    reset(current => ({
      ...current,
      experience: farmerProfile.experience ?? '',
      agriculturalInfo: farmerProfile.agricultural_info ?? '',
    }));
  }, [farmerProfile, reset]);

  const sells = profile?.role === 'farmer' || profile?.role === 'dealer';
  const province = watch('province');
  const city = watch('city');

  // Picks a new photo from the gallery to preview before saving.
  const pickAvatar = async () => {
    setPhotoError(null);
    try {
      const [photo] = await pickFromLibrary({ selectionLimit: 1 });
      if (photo) {
        setAvatarUri(photo.uri);
        setPickedAvatar(photo);
      }
    } catch (error) {
      setPhotoError(errorMessage(error));
    }
  };

  // Uploads a new photo if one was picked, then saves the profile changes.
  const onSubmit = async (values: EditProfileFormValues) => {
    if (!userId) return;
    setSubmitting(true);
    setSaveError(null);
    try {
      let avatarUrl = profile?.avatar_url ?? null;
      if (pickedAvatar) {
        avatarUrl = await uploadAvatar({ userId, image: pickedAvatar });
      }

      // The country is not a question (Pakistan only); it is stored whenever a province or city is.
      const country = values.province || values.city ? COUNTRY : (profile?.country ?? null);
      const location = [values.village, values.city, values.province, country].filter(Boolean).join(', ') || null;

      await updateProfile({
        full_name: values.fullName,
        phone: values.phone,
        location,
        country,
        province: values.province || null,
        city: values.city || null,
        village: values.village || null,
        street: values.street || null,
        avatar_url: avatarUrl,
        ...(sells ? { delivery_charge: Number(values.deliveryCharge) } : {}),
      });

      if (profile?.role === 'farmer') {
        await upsertFarmerProfile({
          experience: values.experience || null,
          agriculturalInfo: values.agriculturalInfo || null,
        });
      }

      await refreshProfile();
      snackbar.show(t('editProfile.saved'));
      navigation.goBack();
    } catch (error) {
      setSaveError(errorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenScaffold
      footer={
        <StickyActionBar>
          <Button label={t('editProfile.submit')} size="lg" loading={submitting} onPress={handleSubmit(onSubmit)} />
        </StickyActionBar>
      }
    >
        <View style={styles.photo}>
          <Avatar name={profile?.full_name} uri={avatarUri} role={profile?.role} size={theme.size.avatarLg} ring />
          <Button label={t('editProfile.changePhoto')} variant="secondary" size="sm" fullWidth={false} onPress={pickAvatar} />
        </View>
        {photoError ? <Banner tone="danger" title={t('editProfile.photoFailed')}>{photoError}</Banner> : null}

        <View>
          <Controller
            control={control}
            name="fullName"
            render={({ field: { ref, onChange, onBlur, value } }) => (
              <TextField
                ref={ref}
                label={t('editProfile.fullName')}
                helper={t('editProfile.fullNameHelper')}
                autoComplete="name"
                textContentType="name"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={errors.fullName?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="phone"
            render={({ field: { onChange, value } }) => (
              <PhoneInput label={t('editProfile.phone')} value={value} onChange={onChange} error={errors.phone?.message} />
            )}
          />
          <LocationPicker
            province={province || null}
            city={city || null}
            onProvinceChange={value => setValue('province', value ?? '')}
            onCityChange={value => setValue('city', value ?? '')}
          />
          <Controller
            control={control}
            name="village"
            render={({ field: { ref, onChange, onBlur, value } }) => (
              <TextField
                ref={ref}
                label={t('editProfile.village')}
                optional
                returnKeyType="next"
                onSubmitEditing={() => setFocus('street')}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
              />
            )}
          />
          <Controller
            control={control}
            name="street"
            render={({ field: { ref, onChange, onBlur, value } }) => (
              <TextField
                ref={ref}
                label={t('editProfile.street')}
                optional
                autoComplete="street-address"
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
              />
            )}
          />

          {sells ? (
            <Controller
              control={control}
              name="deliveryCharge"
              render={({ field: { ref, onChange, onBlur, value } }) => (
                <TextField
                  ref={ref}
                  label={t('editProfile.deliveryCharge')}
                  helper={t('editProfile.deliveryChargeHelper')}
                  error={errors.deliveryCharge?.message}
                  optional
                  prefix="Rs"
                  numeric
                  keyboardType="number-pad"
                  placeholder="0"
                  value={value}
                  // Digits only, so a pasted "1,500" is 1500 and never 0 (MK-04).
                  onChangeText={text => onChange(digitsOnly(text))}
                  onBlur={onBlur}
                />
              )}
            />
          ) : null}

          {profile?.role === 'farmer' ? (
            <>
              <Controller
                control={control}
                name="experience"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label={t('editProfile.experience')}
                    optional
                    placeholder={t('editProfile.experiencePlaceholder')}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                  />
                )}
              />
              <Controller
                control={control}
                name="agriculturalInfo"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextField
                    label={t('editProfile.agriculturalInfo')}
                    optional
                    placeholder={t('editProfile.agriculturalInfoPlaceholder')}
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    multiline
                    numberOfLines={3}
                  />
                )}
              />
            </>
          ) : null}
        </View>

        <FormErrorSummary errors={errors} submitted={submitCount > 0} />
        {saveError ? <Banner tone="danger" title={t('editProfile.saveFailed')}>{saveError}</Banner> : null}

    </ScreenScaffold>
  );
}

// Builds this screen's styles from the theme.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({
    photo: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  });
}
