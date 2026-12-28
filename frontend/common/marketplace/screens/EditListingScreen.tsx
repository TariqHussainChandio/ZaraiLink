// Screen to edit an existing listing and its photos.
import { zodResolver } from '@hookform/resolvers/zod';
import type { NavigationAction } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Banner, Button, ConfirmSheet, QueryState, ScreenScaffold, StickyActionBar, useSnackbar } from '../../components';
import { ListingFormFields, listingFormDefaults, listingSchema, type ListingFormInput, type ListingFormValues } from '../components/ListingFormFields';
import { useMarketplaceText } from '../i18n/translations';
import { ListingPhotos, MAX_LISTING_PHOTOS } from '../components/ListingPhotos';
import { useDeleteListing, useListing, useUpdateListing } from '../hooks/marketplace';
import { useAuthStore } from '../../../state/authStore';
import { pickPhotos, type PickedPhoto } from '../../../utils/photoPicker';
import type { MarketplaceScreenProps } from '../../../navigation/stacks/MarketplaceNavigator';
import { errorMessage } from '../../../utils/errorMessage';

/** Edit or delete one of your listings. The form fills from the current copy of the listing (never a cached one about to
 * be replaced), photos can be removed and added, and leaving with unsaved changes asks first. */
export function EditListingScreen({ route, navigation }: MarketplaceScreenProps<'EditListing'>) {
  const { listingId } = route.params;
  const userId = useAuthStore(state => state.user?.id);
  const snackbar = useSnackbar();
  const t = useMarketplaceText();
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newImages, setNewImages] = useState<PickedPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | undefined>();
  const [discarding, setDiscarding] = useState<NavigationAction | null>(null);
  const [deleting, setDeleting] = useState(false);
  // A save that failed stays on the screen until the next try; an alert could be dismissed unread (A8).
  const [submitError, setSubmitError] = useState<string | null>(null);
  const query = useListing(listingId);
  const { data: listing, isFetching, isFetchedAfterMount } = query;
  // A listing can be on screen from the cache (persisted for a day) while the current copy is still on its way. The form
  // is filled from the current copy, or from the cached one when the request failed (offline), never from a stale copy
  // that is about to be replaced: saving it would overwrite a newer price or quantity.
  const waitingForCurrent = !isFetchedAfterMount && isFetching;
  const updateListing = useUpdateListing();
  const deleteListing = useDeleteListing();
  const done = useRef(false);

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isDirty, dirtyFields },
  } = useForm<ListingFormInput, any, ListingFormValues>({
    resolver: zodResolver(listingSchema),
    defaultValues: listingFormDefaults,
  });

  // Fill the form once. A later background refetch must not overwrite what the seller has already typed.
  const filled = useRef(false);
  useEffect(() => {
    if (!listing || filled.current || waitingForCurrent) return;
    filled.current = true;
    reset({
      title: listing.title,
      description: listing.description ?? '',
      categoryId: listing.category_id,
      // Money and quantities are whole numbers in the app; the boxes hold their digits.
      price: String(Math.round(listing.price)),
      unit: listing.unit,
      quantity: String(Math.round(listing.quantity)),
      brand: listing.brand ?? '',
      condition: listing.condition ?? '',
      cropCompatibility: listing.crop_compatibility,
      country: listing.location?.country ?? null,
      province: listing.location?.province ?? null,
      city: listing.location?.city ?? null,
      inventoryProductId: listing.inventory_product_id ?? null,
      specifications: listing.specifications ?? [],
      deliveryDays: listing.delivery_days ? String(listing.delivery_days) : '',
    });
    setExistingImages(listing.images);
  }, [listing, waitingForCurrent, reset]);

  const photoCount = existingImages.length + newImages.length;
  const photosChanged = listing ? newImages.length > 0 || existingImages.length !== listing.images.length : false;
  const unsaved = isDirty || photosChanged;
  useEffect(
    () =>
      navigation.addListener('beforeRemove', event => {
        if (done.current || !unsaved) return;
        event.preventDefault();
        setDiscarding(event.data.action);
      }),
    [navigation, unsaved],
  );

  // Picks photos from the camera or gallery and adds them.
  const pickImages = async () => {
    const assets = await pickPhotos({ selectionLimit: MAX_LISTING_PHOTOS - photoCount });
    if (assets.length === 0) return;
    setNewImages(current => [...current, ...assets].slice(0, MAX_LISTING_PHOTOS - existingImages.length));
    setPhotoError(undefined);
  };

  // Removes a saved or a newly added photo.
  const removePhoto = (index: number) => {
    if (index < existingImages.length) setExistingImages(current => current.filter((_, i) => i !== index));
    else setNewImages(current => current.filter((_, i) => i !== index - existingImages.length));
  };

  // Checks there is a photo, then saves the changes.
  const onSubmit = async (values: ListingFormValues) => {
    if (!userId) return;
    if (photoCount === 0) {
      setPhotoError(t('edit.noPhoto'));
      return;
    }
    setSubmitError(null);
    const { inventoryProductId, ...fields } = values;
    try {
      await updateListing.mutateAsync({
        id: listingId,
        userId,
        newImages,
        existingImages,
        input: {
          ...fields,
          description: fields.description ?? '',
          brand: fields.brand || null,
          condition: fields.condition || null,
          // D8: the product link is sent only when the seller changed it here (a product, or None to clear it). Left out,
          // the server keeps the link as it is, so saving a new price never undoes a link the dealer set meanwhile from
          // their inventory, and a seller who has no picker never sends one.
          ...(dirtyFields.inventoryProductId ? { inventoryProductId } : {}),
        },
      });
      done.current = true;
      snackbar.show(t('edit.saved'));
      navigation.goBack();
    } catch (err) {
      setSubmitError(errorMessage(err));
    }
  };

  // Submits the form, also flagging a missing photo.
  const submit = () =>
    handleSubmit(onSubmit, () => {
      if (photoCount === 0) setPhotoError(t('edit.noPhoto'));
    })();

  return (
    <>
      <ScreenScaffold
        footer={
          listing && !waitingForCurrent ? (
            <StickyActionBar>
              <Button label={t('edit.save')} size="lg" loading={updateListing.isPending} onPress={submit} />
            </StickyActionBar>
          ) : undefined
        }
      >
        {/* While the current copy is on its way the cached one is not shown, so the screen reads as loading. */}
        <QueryState query={waitingForCurrent ? { ...query, isPending: true, data: undefined } : query} failureTitle={t('shared.loadListingFailed')}>
          <>
            {submitError ? (
              <Banner tone="danger" title={t('edit.failed')}>
                {submitError}
              </Banner>
            ) : null}
            <ListingPhotos
              uris={[...existingImages, ...newImages.map(image => image.uri)]}
              onAdd={pickImages}
              onRemove={removePhoto}
              error={photoError}
              disabled={updateListing.isPending}
            />
            <ListingFormFields control={control} errors={errors} setValue={setValue} watch={watch} />
            <Button label={t('shared.deleteListing')} variant="danger" onPress={() => setDeleting(true)} />
          </>
        </QueryState>
      </ScreenScaffold>
      <ConfirmSheet
        visible={discarding !== null}
        onClose={() => setDiscarding(null)}
        title={t('edit.discardTitle')}
        message={t('edit.discardMessage')}
        confirmLabel={t('edit.discard')}
        keepLabel={t('shared.keepEditing')}
        destructive
        onConfirm={() => {
          const action = discarding;
          done.current = true;
          if (action) navigation.dispatch(action);
        }}
      />
      <ConfirmSheet
        visible={deleting}
        onClose={() => setDeleting(false)}
        title={t('edit.deleteTitle')}
        message={t('edit.deleteMessage')}
        confirmLabel={t('shared.deleteListing')}
        keepLabel={t('edit.keepListing')}
        destructive
        onConfirm={async () => {
          await deleteListing.mutateAsync(listingId);
          done.current = true;
          snackbar.show(t('edit.deleted'));
          navigation.popToTop();
        }}
      />
    </>
  );
}
