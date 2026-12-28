// Inventory: sets the minimum of one product at one place (D30 W3).
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Banner, Button, Sheet, TextField, useToast } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { inventoryErrorMessage } from '../hooks/errors';
import { useSetMinimum } from '../hooks/inventory';
import { useInventoryText } from '../i18n/translations';
import type { ProductView } from '../types/inventory';
import { formatQuantity, minimumRule } from './format';

export interface MinimumSheetProps {
  /** The product and place being set; null keeps the sheet closed. */
  target: { product: ProductView; locationId: string; placeName: string } | null;
  onClose: () => void;
}

export function MinimumSheet({ target, onClose }: MinimumSheetProps) {
  return target ? (
    <MinimumForm key={`${target.product.id}-${target.locationId}`} {...target} onClose={onClose} />
  ) : null;
}

// Mounted per product and place, so the box starts with that pair's own minimum.
function MinimumForm({ product, locationId, placeName, onClose }: NonNullable<MinimumSheetProps['target']> & { onClose: () => void }) {
  const t = useInventoryText();
  const toast = useToast();
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const rule = minimumRule(product, locationId);
  const [text, setText] = useState(rule === null ? '' : String(rule));
  const [error, setError] = useState<string | null>(null);
  const save = useSetMinimum();
  const value = Number(text.trim());
  const valid = text.trim() !== '' && Number.isFinite(value) && value >= 0 && Math.round(value * 100) / 100 === value;

  // Saves a minimum, or with null goes back to the product's own level.
  const submit = async (minimum: number | null) => {
    setError(null);
    try {
      await save.mutateAsync({ productId: product.id, locationId, minimum });
      toast.success(t('minimum.saved'));
      onClose();
    } catch (err) {
      setError(inventoryErrorMessage(err));
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      title={t('minimum.title', { name: product.name, place: placeName })}
      // The actions stay above the keyboard, so the first tap saves.
      footer={
        <View style={styles.actions}>
          <Button label={t('minimum.save')} disabled={!valid} loading={save.isPending} onPress={() => submit(value)} />
          {rule === null ? null : (
            <Button
              label={t('minimum.useUsual', { quantity: formatQuantity(product.reorder_threshold, product.unit) })}
              variant="secondary"
              disabled={save.isPending}
              onPress={() => submit(null)}
            />
          )}
        </View>
      }
    >
      <TextField
        label={t('minimum.label', { unit: product.unit })}
        helper={t('minimum.help')}
        value={text}
        onChangeText={setText}
        keyboardType="decimal-pad"
        error={text.trim() !== '' && !valid ? t('minimum.invalid') : undefined}
      />
      {error ? (
        <Banner tone="danger" title={t('shared.notSaved')}>
          {error}
        </Banner>
      ) : null}
    </Sheet>
  );
}

// Builds this component's styles from the theme.
function makeStyles({ space }: Theme) {
  return StyleSheet.create({ actions: { gap: space[3] } });
}
