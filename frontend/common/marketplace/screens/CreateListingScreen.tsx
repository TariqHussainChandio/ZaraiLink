// Screen to create a new listing with photos.
import { zodResolver } from '@hookform/resolvers/zod';
import type { NavigationAction } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Banner, Button, ConfirmSheet, ScreenScaffold, StepIndicator, StickyActionBar, useSnackbar } from '../../components';
import { ListingFormFields, listingFormDefaults, listingSchema, type ListingFormInput, type ListingFormValues } from '../components/ListingFormFields';
import { useMarketplaceText } from '../i18n/translations';
import { ListingPhotos, MAX_LISTING_PHOTOS } from '../components/ListingPhotos';
import { ListingPreview } from '../components/ListingPreview';
import { MARKETPLACE_ROUTES } from '../../constants/routes';
import { useCreateListing } from '../hooks/marketplace';
import { useAuthStore } from '../../../state/authStore';
import { pickPhotos, type PickedPhoto } from '../../../utils/photoPicker';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';
import { errorMessage } from '../../../utils/errorMessage';

/** A new listing in three steps (U6): photos, what it is, price and quantity; then where it is and the optional details;
 * then a preview. Back goes a step back, and from the first step of a half-filled form asks before throwing it away; Publish ends on the new listing with "Listing published". */
export function CreateListingScreen({ navigation }: MarketplaceScreenProps<'CreateListing'>) {
  const userId = useAuthStore(state => state.user?.id);
  const profile = useAuthStore(state => state.profile);
  const snackbar = useSnackbar();
  const t = useMarketplaceText();
  const [images, setImages] = useState<PickedPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | undefined>();
  // A refused publish stays on the screen (and is announced) until the next try; an alert could be dismissed unread (A8).
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState<NavigationAction | null>(null);
  const createListing = useCreateListing();
  // Set once the listing is saved, so leaving the screen after Publish is not mistaken for abandoning the form.
  const done = useRef(false);
  const [step, setStep] = useState(0);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    trigger,
    getValues,
    getFieldState,
    formState: { errors, isDirty },
  } = useForm<ListingFormInput, any, ListingFormValues>({
    resolver: zodResolver(listingSchema),
    // The seller's own place is the likeliest place of the goods, so the form starts with it.
    defaultValues: { ...listingFormDefaults, country: profile?.country ?? null, province: profile?.province ?? null, city: profile?.city ?? null },
  });

  // Checking one step with trigger() does not turn on react-hook-form's re-checking, so without this a corrected field
  // stayed marked wrong until Continue was pressed again.
  useEffect(() => {
    const subscription = watch((_values, { name }) => {
      if (name && getFieldState(name).invalid) trigger(name);
    });
    return () => subscription.unsubscribe();
  }, [watch, getFieldState, trigger]);

  const unsaved = isDirty || images.length > 0;
  useEffect(
    () =>
      navigation.addListener('beforeRemove', event => {
        if (done.current) return;
        if (step > 0) {
          event.preventDefault();
          setStep(step - 1);
          return;
        }
        if (!unsaved) return;
        event.preventDefault();
        setDiscarding(event.data.action);
      }),
    [navigation, unsaved, step],
  );

  // Picks photos from the camera or gallery and adds them.
  const pickImages = async () => {
    const assets = await pickPhotos({ selectionLimit: MAX_LISTING_PHOTOS - images.length });
    if (assets.length === 0) return;
    // Added to the photos already chosen, never instead of them: a camera adds one at a time.
    setImages(current => [...current, ...assets].slice(0, MAX_LISTING_PHOTOS));
    setPhotoError(undefined);
  };

  // Checks there is a photo, then saves the new listing.
  const onSubmit = async (values: ListingFormValues) => {
    if (!userId) return;
    if (images.length === 0) {
      setPhotoError(t('create.noPhoto'));
      return;
    }
    setSubmitError(null);
    try {
      const listing = await createListing.mutateAsync({
        userId,
        images,
        input: { ...values, description: values.description ?? '', brand: values.brand || null, condition: values.condition || null },
      });
      done.current = true;
      snackbar.show(t('create.published'));
      navigation.replace(MARKETPLACE_ROUTES.ListingDetail, { listingId: listing.id });
    } catch (error) {
      setSubmitError(errorMessage(error));
    }
  };

  // Each step is checked before the next, with every problem on it shown at once.
  const next = async () => {
    const valid = await trigger(step === 0 ? ['title', 'price', 'unit', 'quantity'] : ['specifications', 'deliveryDays']);
    if (step === 0 && images.length === 0) {
      setPhotoError(t('create.noPhoto'));
      return;
    }
    if (valid) setStep(step + 1);
  };

  // An answer changed since its step was checked sends the seller back to the first step.
  const submit = () => handleSubmit(onSubmit, () => setStep(0))();

  const steps = [t('create.steps.basics'), t('create.steps.details'), t('create.steps.preview')];
  const last = steps.length - 1;

  return (
    <>
      <ScreenScaffold
        // A new step starts at its top; the form keeps its values.
        key={step}
        footer={
          <StickyActionBar>
            {step === last ? (
              <Button label={t('create.publish')} size="lg" loading={createListing.isPending} onPress={submit} />
            ) : (
              <Button label={t('create.next')} size="lg" onPress={next} />
            )}
          </StickyActionBar>
        }
      >
        <StepIndicator steps={steps} current={step} />
        {submitError ? (
          <Banner tone="danger" title={t('create.failed')}>
            {submitError}
          </Banner>
        ) : null}
        {step === 0 ? (
          <ListingPhotos
            uris={images.map(image => image.uri)}
            onAdd={pickImages}
            onRemove={index => setImages(current => current.filter((_, i) => i !== index))}
            error={photoError}
            disabled={createListing.isPending}
          />
        ) : null}
        {step < last ? (
          <ListingFormFields control={control} errors={errors} setValue={setValue} watch={watch} section={step === 0 ? 'basics' : 'details'} />
        ) : (
          <ListingPreview values={getValues()} photo={images[0]?.uri} />
        )}
        {step > 0 ? <Button label={t('create.back')} variant="quiet" onPress={() => setStep(step - 1)} /> : null}
      </ScreenScaffold>
      <ConfirmSheet
        visible={discarding !== null}
        onClose={() => setDiscarding(null)}
        title={t('create.discardTitle')}
        message={t('create.discardMessage')}
        confirmLabel={t('create.discard')}
        keepLabel={t('shared.keepEditing')}
        destructive
        onConfirm={() => {
          const action = discarding;
          done.current = true;
          if (action) navigation.dispatch(action);
        }}
      />
    </>
  );
}
