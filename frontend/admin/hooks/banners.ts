// Admin: React Query hooks for the home banners.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../hooks/keys';
import type { PickedPhoto } from '../../utils/photoPicker';
import { createBanner, deleteBanner, fetchAdminBanners, updateBanner, uploadCatalogImage } from '../services/bannersService';
import type { BannerInput, BannerUpdateInput } from '../types/banners';

const adminBannersKey = [...queryKeys.admin.all, 'banners'] as const;

// Refreshes the admin's list and the banners shoppers see.
function useInvalidateBanners() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: adminBannersKey }),
      queryClient.invalidateQueries({ queryKey: queryKeys.marketplace.banners() }),
    ]);
}

export function useAdminBanners() {
  return useQuery({ queryKey: adminBannersKey, queryFn: fetchAdminBanners });
}

// Creates a banner from a picked picture, or changes one (a new picture only when one was picked).
export function useSaveBanner() {
  const invalidate = useInvalidateBanners();
  return useMutation({
    mutationFn: async ({ id, input, photo }: { id?: string; input: BannerUpdateInput; photo: PickedPhoto | null }) => {
      const image_url = photo ? await uploadCatalogImage(photo) : input.image_url;
      return id ? updateBanner(id, { ...input, image_url }) : createBanner({ ...input, image_url } as BannerInput);
    },
    onSuccess: invalidate,
  });
}

export function useDeleteBanner() {
  const invalidate = useInvalidateBanners();
  return useMutation({ mutationFn: deleteBanner, onSuccess: invalidate });
}

// Uploads a catalogue picture and returns its address.
export function useUploadCatalogImage() {
  return useMutation({ mutationFn: uploadCatalogImage });
}
