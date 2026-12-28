// Admin: add, rename and delete marketplace categories, with the English and the Urdu name side by side (D21).
import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Banner, Button, ListGroup, ListRow, QueryState, ScreenScaffold, Sheet, StickyActionBar, TextField } from '../../common/components';
import { errorMessage } from '../../utils/errorMessage';
import type { PickedPhoto } from '../../utils/photoPicker';
import { AdminActionSheet, type AdminAction } from '../components/AdminActionSheet';
import { PictureField } from '../components/PictureField';
import { useUploadCatalogImage } from '../hooks/banners';
import { UrduTextField } from '../components/UrduTextField';
import { useAdminCategories, useDeleteCategory, useSaveCategory } from '../hooks/admin';
import { useAdminText } from '../i18n/translations';
import type { AdminCategory } from '../types/categories';

// The machine name of a new category, made from its name: "Farm tools" becomes "farm-tools". Nobody types it (AD-15); it
// is not changed when a category is renamed, because listings and links may already use it.
function slugFrom(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// The API's limit on the Urdu name (CategoryInput, backend/app/common/marketplace/schemas.py); the field stops there.
const MAX_NAME = 120;

/**
 * The marketplace categories (SRDS §8). Every change is audited by the API (BR-15), an Urdu name too. The list and the
 * editor read the raw admin list (/marketplace/admin/categories), never the marketplace's translated one: Rename is
 * filled from the English `name` as stored, so an Urdu console can never save an Urdu name into the English column. The
 * Urdu name is optional; left empty, the marketplace shows the English name to Urdu readers (D21 fallback).
 */
export function CategoryManagementScreen() {
  const t = useAdminText();
  const query = useAdminCategories();
  const { rows: categories, refetch } = query;
  const saveCategory = useSaveCategory();
  const uploadPicture = useUploadCatalogImage();
  const removeCategory = useDeleteCategory();
  const [selected, setSelected] = useState<AdminCategory | null>(null);
  const [editing, setEditing] = useState<AdminCategory | 'new' | null>(null);
  const [name, setName] = useState('');
  const [nameUr, setNameUr] = useState('');
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [action, setAction] = useState<AdminAction | null>(null);

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  // Opens the editor for a new category or an existing one, filled from the raw names.
  const openEditor = (category: AdminCategory | 'new') => {
    setSelected(null);
    setName(category === 'new' ? '' : category.name);
    setNameUr(category === 'new' ? '' : (category.name_ur ?? ''));
    setPhoto(null);
    setImageUrl(category === 'new' ? null : (category.image_url ?? null));
    setNameError(undefined);
    setFailure(null);
    setEditing(category);
  };

  // Validates and saves the category being edited.
  const save = async () => {
    const trimmed = name.trim();
    const trimmedUr = nameUr.trim();
    if (trimmed.length < 2) {
      setNameError(t('categories.nameTooShort'));
      return;
    }
    const current = editing;
    const slug = current && current !== 'new' ? current.slug : slugFrom(trimmed);
    if (!slug) {
      setNameError(t('categories.nameNeedsLetters'));
      return;
    }
    setNameError(undefined);
    setFailure(null);
    setSaving(true);
    try {
      const image_url = photo ? await uploadPicture.mutateAsync(photo) : imageUrl;
      await saveCategory.mutateAsync({
        id: current && current !== 'new' ? current.id : undefined,
        // An empty Urdu name is sent as null: "not translated", which falls back to the English.
        input: { name: trimmed, name_ur: trimmedUr || null, slug, icon: current && current !== 'new' ? current.icon : null, image_url },
      });
      setEditing(null);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  // Asks the admin to confirm deleting a category.
  const askDelete = (category: AdminCategory) => {
    setSelected(null);
    setAction({
      title: t('categories.deleteTitle', { name: category.name }),
      message: t('categories.deleteMessage', { name: category.name }),
      confirmLabel: t('categories.deleteConfirm', { name: category.name }),
      destructive: true,
      run: () => removeCategory.mutateAsync(category.id),
      done: t('categories.deleted', { name: category.name }),
    });
  };

  return (
    <>
      <ScreenScaffold
        onRefresh={() => refetch()}
        refreshing={query.isRefetching}
        footer={
          <StickyActionBar>
            <Button label={t('categories.add')} size="lg" onPress={() => openEditor('new')} />
          </StickyActionBar>
        }
      >
        <QueryState
          query={query}
          failureTitle={t('categories.failed')}
          isEmpty={categories.length === 0}
          empty={{ title: t('categories.emptyTitle'), description: t('categories.emptyHint') }}
        >
          <ListGroup>
            {categories.map(category => (
              <ListRow
                key={category.id}
                title={category.name}
                meta={category.name_ur ?? t('categories.noUrdu')}
                onPress={() => setSelected(category)}
              />
            ))}
          </ListGroup>
        </QueryState>
      </ScreenScaffold>

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title={selected?.name ?? t('categories.category')}>
        <ListGroup>
          <ListRow title={t('categories.rename')} onPress={() => selected && openEditor(selected)} />
          <ListRow
            title={t('categories.deleteConfirm', { name: selected?.name ?? t('categories.category') })}
            onPress={() => selected && askDelete(selected)}
          />
        </ListGroup>
      </Sheet>

      <Sheet
        visible={editing !== null}
        onClose={() => !saving && setEditing(null)}
        title={editing === 'new' ? t('categories.newTitle') : t('categories.rename')}
        footer={<Button label={editing === 'new' ? t('categories.addConfirm') : t('categories.save')} size="lg" loading={saving} onPress={save} />}
      >
        <TextField
          label={t('categories.nameEn')}
          placeholder={t('categories.namePlaceholder')}
          value={name}
          onChangeText={setName}
          error={nameError}
          editable={!saving}
        />
        <UrduTextField
          label={t('categories.nameUr')}
          placeholder={t('categories.nameUrPlaceholder')}
          helper={t('categories.nameUrHelper')}
          value={nameUr}
          onChangeText={setNameUr}
          editable={!saving}
          maxLength={MAX_NAME}
        />
        <PictureField
          uri={photo?.uri ?? imageUrl}
          disabled={saving}
          onPick={setPhoto}
          onRemove={() => {
            setPhoto(null);
            setImageUrl(null);
          }}
        />
        {failure ? (
          <Banner tone="danger" title={t('categories.saveFailed')}>
            {failure}
          </Banner>
        ) : null}
      </Sheet>

      <AdminActionSheet action={action} onClose={() => setAction(null)} />
    </>
  );
}
