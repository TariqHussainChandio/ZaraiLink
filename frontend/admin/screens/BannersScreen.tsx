// Admin: the pictures at the top of the home screen: add, change, switch off and delete.
import React, { useState } from 'react';
import { Banner, Button, ListGroup, ListRow, QueryState, ScreenScaffold, SelectField, Sheet, StickyActionBar, SwitchRow, TextField } from '../../common/components';
import { errorMessage } from '../../utils/errorMessage';
import type { PickedPhoto } from '../../utils/photoPicker';
import { AdminActionSheet, type AdminAction } from '../components/AdminActionSheet';
import { PictureField } from '../components/PictureField';
import { UrduTextField } from '../components/UrduTextField';
import { useAdminCategories } from '../hooks/admin';
import { useAdminBanners, useDeleteBanner, useSaveBanner } from '../hooks/banners';
import { useAdminText } from '../i18n/translations';
import type { AdminBanner } from '../types/banners';

// The API's limits (BannerInput, backend/app/common/marketplace/schemas.py).
const MAX_TITLE = 80;
const NO_CATEGORY = 'none';

interface Draft {
  id?: string;
  title: string;
  titleUr: string;
  categoryId: string | null;
  active: boolean;
  order: string;
  imageUrl: string | null;
  photo: PickedPhoto | null;
}

const NEW: Draft = { title: '', titleUr: '', categoryId: null, active: true, order: '0', imageUrl: null, photo: null };

/** Every change here is an admin write the database audits (BR-15). A banner is a picture and a few words; it carries no
 * price or discount, so it can promise nothing the market does not show. */
export function BannersScreen() {
  const t = useAdminText();
  const query = useAdminBanners();
  const banners = query.data ?? [];
  const { rows: categories } = useAdminCategories();
  const saveBanner = useSaveBanner();
  const removeBanner = useDeleteBanner();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<{ title?: string; picture?: boolean }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [action, setAction] = useState<AdminAction | null>(null);
  const saving = saveBanner.isPending;

  const change = (patch: Partial<Draft>) => setDraft(current => (current ? { ...current, ...patch } : current));
  const open = (banner?: AdminBanner) => {
    setErrors({});
    setFailure(null);
    setDraft(
      banner
        ? {
            id: banner.id,
            title: banner.title,
            titleUr: banner.title_ur ?? '',
            categoryId: banner.category_id ?? null,
            active: banner.is_active,
            order: String(banner.sort_order),
            imageUrl: banner.image_url,
            photo: null,
          }
        : NEW,
    );
  };

  const save = async () => {
    if (!draft) return;
    const title = draft.title.trim();
    const hasPicture = !!(draft.photo || draft.imageUrl);
    setErrors({ title: title ? undefined : t('banners.titleRequired'), picture: !hasPicture });
    if (!title || !hasPicture) return;
    setFailure(null);
    try {
      await saveBanner.mutateAsync({
        id: draft.id,
        photo: draft.photo,
        input: {
          title,
          title_ur: draft.titleUr.trim() || null,
          category_id: draft.categoryId,
          is_active: draft.active,
          sort_order: Math.min(999, Number(draft.order.replace(/\D/g, '')) || 0),
          image_url: draft.imageUrl ?? undefined,
        },
      });
      setDraft(null);
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  const askDelete = (id: string, title: string) => {
    setDraft(null);
    setAction({
      title: t('banners.deleteTitle', { name: title }),
      message: t('banners.deleteMessage'),
      confirmLabel: t('banners.delete'),
      destructive: true,
      run: () => removeBanner.mutateAsync(id),
      done: t('banners.deleted', { name: title }),
    });
  };

  const editingId = draft?.id;
  return (
    <>
      <ScreenScaffold
        onRefresh={() => query.refetch()}
        refreshing={query.isRefetching}
        footer={
          <StickyActionBar>
            <Button label={t('banners.add')} size="lg" onPress={() => open()} />
          </StickyActionBar>
        }
      >
        <QueryState query={query} failureTitle={t('banners.failed')} isEmpty={banners.length === 0} empty={{ title: t('banners.emptyTitle'), description: t('banners.emptyHint') }}>
          <ListGroup>
            {banners.map(banner => (
              <ListRow key={banner.id} title={banner.title} meta={banner.is_active ? t('banners.on') : t('banners.off')} onPress={() => open(banner)} />
            ))}
          </ListGroup>
        </QueryState>
      </ScreenScaffold>

      <Sheet
        visible={draft !== null}
        onClose={() => !saving && setDraft(null)}
        title={editingId ? t('banners.editTitle') : t('banners.newTitle')}
        footer={<Button label={t('banners.save')} size="lg" loading={saving} onPress={save} />}
      >
        {draft ? (
          <>
            <PictureField uri={draft.photo?.uri ?? draft.imageUrl} disabled={saving} onPick={photo => change({ photo })} />
            {errors.picture ? <Banner tone="danger" title={t('banners.pictureRequired')} /> : null}
            <TextField label={t('banners.titleEn')} value={draft.title} onChangeText={title => change({ title })} error={errors.title} maxLength={MAX_TITLE} editable={!saving} />
            <UrduTextField label={t('banners.titleUr')} value={draft.titleUr} onChangeText={titleUr => change({ titleUr })} maxLength={MAX_TITLE} editable={!saving} />
            <SelectField
              label={t('banners.category')}
              value={draft.categoryId ?? NO_CATEGORY}
              options={[{ id: NO_CATEGORY, label: t('banners.noCategory') }, ...categories.map(category => ({ id: category.id, label: category.name }))]}
              onSelect={id => change({ categoryId: id === NO_CATEGORY ? null : id })}
              searchable={false}
            />
            <TextField label={t('banners.order')} value={draft.order} onChangeText={order => change({ order })} numeric keyboardType="number-pad" maxLength={3} editable={!saving} />
            <SwitchRow label={t('banners.show')} value={draft.active} onValueChange={active => change({ active })} disabled={saving} />
            {editingId ? <Button label={t('banners.delete')} variant="quiet" disabled={saving} onPress={() => askDelete(editingId, draft.title)} /> : null}
            {failure ? (
              <Banner tone="danger" title={t('banners.saveFailed')}>
                {failure}
              </Banner>
            ) : null}
          </>
        ) : null}
      </Sheet>

      <AdminActionSheet action={action} onClose={() => setAction(null)} />
    </>
  );
}
