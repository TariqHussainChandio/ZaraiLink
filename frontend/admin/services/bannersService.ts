// Admin calls for home banners, and the upload of catalogue pictures (banners and categories).
import { apiFetch } from '../../services/api/client';
import { supabase } from '../../services/supabase/client';
import { extensionFromMimeType } from '../../utils/mimeExtension';
import type { PickedPhoto } from '../../utils/photoPicker';
import type { AdminBanner, BannerInput, BannerUpdateInput } from '../types/banners';

export function fetchAdminBanners(): Promise<AdminBanner[]> {
  return apiFetch('/api/v1/marketplace/admin/banners');
}

export function createBanner(input: BannerInput): Promise<AdminBanner> {
  return apiFetch('/api/v1/marketplace/banners', { method: 'POST', body: input });
}

export function updateBanner(id: string, input: BannerUpdateInput): Promise<AdminBanner> {
  return apiFetch(`/api/v1/marketplace/banners/${id}`, { method: 'PATCH', body: input });
}

export async function deleteBanner(id: string): Promise<void> {
  await apiFetch(`/api/v1/marketplace/banners/${id}`, { method: 'DELETE' });
}

/** Uploads a picture to the public catalog-images bucket (the storage policy asks for an admin with a second factor)
 * and returns its address. */
export async function uploadCatalogImage(photo: PickedPhoto): Promise<string> {
  const path = `${Date.now()}-${Math.round(Math.random() * 1e6)}.${extensionFromMimeType(photo.mimeType)}`;
  const body = await (await fetch(photo.uri)).arrayBuffer();
  const { error } = await supabase.storage.from('catalog-images').upload(path, body, { contentType: photo.mimeType ?? 'image/jpeg' });
  if (error) throw error;
  return supabase.storage.from('catalog-images').getPublicUrl(path).data.publicUrl;
}
