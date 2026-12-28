// Checkout step 1: how the buyer gets the goods, where to, and the number to call. A saved address fills the fields.
import React, { useMemo } from 'react';
import { type Control, Controller, type UseFormSetFocus } from 'react-hook-form';
import { StyleSheet, Text } from 'react-native';
import { z } from 'zod';
import { Button, Card, ChipRow, isValidE164, PhoneInput, SwitchRow, TextField } from '../../components';
import type { SavedAddress } from '../../profile';
import { useTheme, type Theme } from '../../../theme';
import { type OrdersText, useOrdersText } from '../i18n/translations';
import type { Fulfilment } from '../types/orders';

/** The chip for typing an address that is not saved. */
export const NEW_ADDRESS = 'new';

// The delivery details form. An address is needed only when the goods are brought to the buyer; a phone always.
export function makeDeliverySchema(t: OrdersText) {
  return z
    .object({
      fulfilment: z.enum(['delivery', 'pickup']),
      address: z.string().trim().max(300),
      city: z.string().trim().max(80),
      phone: z
        .string()
        .nullable()
        .refine(value => !!value && isValidE164(value), t('checkout.phoneRequired')),
      note: z.string().trim().max(500),
      save: z.boolean(),
      label: z.string().trim().max(40),
    })
    .superRefine((values, context) => {
      if (values.fulfilment !== 'delivery') return;
      if (!values.address) context.addIssue({ code: 'custom', path: ['address'], message: t('checkout.addressRequired') });
      if (!values.city) context.addIssue({ code: 'custom', path: ['city'], message: t('checkout.cityRequired') });
    });
}

export type DeliveryValues = z.infer<ReturnType<typeof makeDeliverySchema>>;

export interface DeliveryStepProps {
  control: Control<DeliveryValues>;
  setFocus: UseFormSetFocus<DeliveryValues>;
  fulfilment: Fulfilment;
  saved: SavedAddress[];
  /** The saved address in the fields, or NEW_ADDRESS. */
  chosen: string;
  onChoose: (id: string) => void;
  saving: boolean;
  onMakeDefault: (entry: SavedAddress) => void;
  onRemove: (entry: SavedAddress) => void;
}

export function DeliveryStep({ control, setFocus, fulfilment, saved, chosen, onChoose, saving, onMakeDefault, onRemove }: DeliveryStepProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useOrdersText();
  const current = saved.find(entry => entry.id === chosen);

  return (
    <Card style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {t('checkout.receive')}
      </Text>
      <Controller
        control={control}
        name="fulfilment"
        render={({ field: { onChange, value } }) => (
          <ChipRow<Fulfilment>
            wrap
            value={value}
            onChange={onChange}
            options={[
              { value: 'delivery', label: t('checkout.delivery') },
              { value: 'pickup', label: t('checkout.pickup') },
            ]}
          />
        )}
      />
      {fulfilment === 'delivery' ? (
        <>
          {saved.length > 0 ? (
            <ChipRow<string>
              wrap
              value={chosen}
              onChange={onChoose}
              options={[
                ...saved.map(entry => ({ value: entry.id, label: entry.label })),
                { value: NEW_ADDRESS, label: t('checkout.newAddress') },
              ]}
            />
          ) : null}
          {current && !current.is_default ? (
            <Button label={t('checkout.makeDefault')} variant="quiet" onPress={() => onMakeDefault(current)} />
          ) : null}
          {current ? <Button label={t('checkout.removeAddress')} variant="quiet" onPress={() => onRemove(current)} /> : null}
          <Controller
            control={control}
            name="address"
            render={({ field: { ref, onChange, onBlur, value }, fieldState }) => (
              <TextField
                ref={ref}
                label={t('checkout.address')}
                autoComplete="street-address"
                maxLength={300}
                returnKeyType="next"
                onSubmitEditing={() => setFocus('city')}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="city"
            render={({ field: { ref, onChange, onBlur, value }, fieldState }) => (
              <TextField
                ref={ref}
                label={t('checkout.city')}
                maxLength={80}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                error={fieldState.error?.message}
              />
            )}
          />
        </>
      ) : (
        <Text style={styles.hint}>{t('checkout.pickupHint')}</Text>
      )}
      <Controller
        control={control}
        name="phone"
        render={({ field: { onChange, value }, fieldState }) => (
          <PhoneInput label={t('checkout.phone')} value={value} onChange={onChange} error={fieldState.error?.message} />
        )}
      />
      {fulfilment === 'delivery' && chosen === NEW_ADDRESS ? (
        <>
          <Controller
            control={control}
            name="save"
            render={({ field: { onChange, value } }) => (
              <SwitchRow label={t('checkout.saveAddress')} value={value} onValueChange={onChange} />
            )}
          />
          {saving ? (
            <Controller
              control={control}
              name="label"
              render={({ field: { onChange, onBlur, value } }) => (
                <TextField
                  label={t('checkout.addressLabel')}
                  optional
                  helper={t('checkout.addressLabelHelper')}
                  maxLength={40}
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                />
              )}
            />
          ) : null}
        </>
      ) : null}
      <Controller
        control={control}
        name="note"
        render={({ field: { onChange, onBlur, value } }) => (
          <TextField
            label={t('checkout.note')}
            optional
            helper={t('checkout.noteHelper')}
            maxLength={500}
            multiline
            value={value}
            onChangeText={onChange}
            onBlur={onBlur}
          />
        )}
      />
    </Card>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    card: { gap: space[3] },
    title: { ...typography.title, color: colors.ink },
    hint: { ...typography.caption, color: colors.ink3 },
  });
}
