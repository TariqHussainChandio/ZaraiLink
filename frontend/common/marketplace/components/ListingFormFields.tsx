// Shared form fields for creating and editing a listing.
import React, { useMemo } from 'react';
import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormSetValue,
  type UseFormWatch,
} from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';
import { Button, LocationPicker, SelectField, TextField, type SelectOption } from '../../components';
import { useUnits } from '../../reference-data';
import { useCategories, useLinkableInventoryProducts } from '../hooks/marketplace';
import { useAuthStore } from '../../../state/authStore';
import { useTheme, type Theme } from '../../../theme';
import { marketplaceText, useMarketplaceText } from '../i18n/translations';
import { digitsOnly } from '../utils/digits';

/** A message in the current language, made when zod validates (never at import time, when the language is not set yet). */
const message = (key: string) => ({ error: () => marketplaceText(key) });

/** A whole number above zero typed into a text box. Only the digits count, so "1,500" is 1500 and never 0 (MK-04). */
const positiveWhole = (key: string) =>
  z
    .string()
    .transform(text => Number(digitsOnly(text) || 0))
    .refine(value => value > 0, message(key));

/** A whole number of zero or more (D20: a quantity of 0 lists the product as out of stock); the box must not be empty. */
const wholeOrZero = (key: string) =>
  z
    .string()
    .refine(text => digitsOnly(text) !== '', message(key))
    .transform(text => Number(digitsOnly(text)));

const MAX_SPECIFICATIONS = 10;
const MAX_DELIVERY_DAYS = 30;

// Validation rules for the listing form.
export const listingSchema = z.object({
  title: z.string().trim().min(2, message('form.titleMin')),
  description: z.string().optional(),
  categoryId: z.string().nullable(),
  price: positiveWhole('form.priceRequired'),
  unit: z.string().min(1, message('form.unitRequired')),
  // 0 is allowed: the listing then shows as out of stock (listing_availability, 20261022090000_inventory_sync.sql).
  quantity: wholeOrZero('form.quantityRequired'),
  brand: z.string(),
  condition: z.string(),
  // D20: the form no longer asks which crops a product suits. The field stays so an edit keeps what an older listing
  // saved, and a new listing sends none.
  cropCompatibility: z.array(z.string()),
  country: z.string().nullable(),
  province: z.string().nullable(),
  city: z.string().nullable(),
  /** D8: an approved dealer's linked inventory product; null when unlinked (and always for everyone else). */
  inventoryProductId: z.string().nullable(),
  /** U2: rows left empty are dropped; a half-filled one is asked about. */
  specifications: z
    .array(z.object({ label: z.string(), value: z.string() }))
    .transform(rows => rows.map(row => ({ label: row.label.trim(), value: row.value.trim() })).filter(row => row.label || row.value))
    .refine(rows => rows.every(row => row.label && row.value), message('form.specIncomplete')),
  /** Empty means the seller gives no delivery time. */
  deliveryDays: z
    .string()
    .transform(text => (digitsOnly(text) === '' ? null : Number(digitsOnly(text))))
    .refine(days => days === null || (days >= 1 && days <= MAX_DELIVERY_DAYS), message('form.deliveryDaysRange')),
});

// The price and quantity boxes hold text (digits), the submitted values are numbers: react-hook-form's useForm needs the
// input shape for the fields and the output shape for what handleSubmit hands over.
export type ListingFormInput = z.input<typeof listingSchema>;
// The form values after validation.
export type ListingFormValues = z.output<typeof listingSchema>;

/** Price and quantity start empty, not as a visible "0" the seller must type after (MK-09). */
export const listingFormDefaults: ListingFormInput = {
  title: '',
  description: '',
  categoryId: null,
  price: '',
  unit: '',
  quantity: '',
  brand: '',
  condition: '',
  cropCompatibility: [],
  country: null,
  province: null,
  city: null,
  inventoryProductId: null,
  specifications: [],
  deliveryDays: '',
};

/** The picker's "no product" choice; SelectField needs a string id for it. */
const NO_PRODUCT = 'none';

// Props for ListingFormFields.
export interface ListingFormFieldsProps {
  control: Control<ListingFormInput, any, ListingFormValues>;
  errors: FieldErrors<ListingFormInput>;
  setValue: UseFormSetValue<ListingFormInput>;
  watch: UseFormWatch<ListingFormInput>;
  /** One step of a new listing (U6); left out, every field shows, as when editing. */
  section?: 'basics' | 'details';
}

/** The data-entry fields shared by CreateListingScreen and EditListingScreen: what is sold, how it is priced, where it is,
 * and the optional details. Photos are the screens' own (new photos and saved ones differ). */
export function ListingFormFields({ control, errors, setValue, watch, section }: ListingFormFieldsProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useMarketplaceText();
  const { data: categories = [] } = useCategories();
  const { data: units = [], isPending: unitsLoading } = useUnits();
  // Only an approved dealer has an inventory to link (BR-03/04, D8); the API refuses anyone else, so nobody else asks.
  const canLinkProduct = useAuthStore(
    state => state.profile?.role === 'dealer' && state.profile.account_status === 'approved',
  );
  const products = useLinkableInventoryProducts(canLinkProduct);
  // The dealer's inventory products to link, starting with "None".
  const productOptions = useMemo<SelectOption[]>(
    () => [
      { id: NO_PRODUCT, label: t('form.none') },
      ...(products.data ?? [])
        .filter(product => product.is_active)
        .map(product => ({ id: product.id, label: `${product.name} · ${product.sku}` })),
    ],
    [products.data, t],
  );

  const country = watch('country');
  const province = watch('province');
  const city = watch('city');
  const unit = watch('unit');

  // The category choices for the picker.
  const categoryOptions = useMemo<SelectOption[]>(() => categories.map(category => ({ id: category.id, label: category.name })), [categories]);
  // A listing is sold by weight, volume or count, never by area. Each choice is the unit's label in the language shown
  // ("بوری", not "bag"); the code is what is saved (D21). A unit saved before this list existed ("40kg bag") still
  // shows, instead of reading as nothing chosen.
  const unitOptions = useMemo<SelectOption[]>(() => {
    const listed = units.filter(u => u.applies_to !== 'area').map(u => ({ id: u.code, label: u.label }));
    return unit && !listed.some(option => option.id === unit) ? [{ id: unit, label: unit }, ...listed] : listed;
  }, [units, unit]);
  // The price and quantity suffixes name the chosen unit by its label too.
  const per = (unit && (units.find(u => u.code === unit)?.label ?? unit)) || t('form.unit');

  return (
    <View style={styles.form}>
      {section !== 'details' ? (
        <>
        <Controller
          control={control}
          name="title"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField label={t('form.name')} value={value} onChangeText={onChange} onBlur={onBlur} error={errors.title?.message} />
          )}
        />

        <Controller
          control={control}
          name="categoryId"
          render={({ field: { onChange, value } }) => (
            <SelectField label={t('shared.category')} placeholder={t('form.categoryPlaceholder')} value={value} options={categoryOptions} onSelect={onChange} searchable={false} />
          )}
        />

        <Controller
          control={control}
          name="unit"
          render={({ field: { onChange, value } }) => (
            <SelectField
              label={t('form.soldBy')}
              placeholder={t('form.unitPlaceholder')}
              value={value || null}
              options={unitOptions}
              onSelect={onChange}
              loading={unitsLoading}
              error={errors.unit?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="price"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('form.price')}
              prefix="Rs"
              suffix={t('shared.perUnit', { unit: per })}
              numeric
              keyboardType="number-pad"
              value={value}
              onChangeText={text => onChange(digitsOnly(text))}
              onBlur={onBlur}
              error={errors.price?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="quantity"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('form.quantity')}
              suffix={per}
              numeric
              keyboardType="number-pad"
              value={value}
              onChangeText={text => onChange(digitsOnly(text))}
              onBlur={onBlur}
              error={errors.quantity?.message}
            />
          )}
        />

        </>
      ) : null}

      {section !== 'basics' ? (
        <>
        <LocationPicker
          country={country}
          province={province}
          city={city}
          labels={{ province: t('form.province'), city: t('shared.city') }}
          onCountryChange={value => setValue('country', value)}
          onProvinceChange={value => setValue('province', value)}
          onCityChange={value => setValue('city', value)}
        />

        <Text style={styles.heading} accessibilityRole="header">
          {t('form.moreDetails')}
        </Text>

        <Controller
          control={control}
          name="description"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField label={t('form.description')} optional value={value} onChangeText={onChange} onBlur={onBlur} multiline numberOfLines={4} textAlignVertical="top" />
          )}
        />

        <View style={styles.row}>
          <View style={styles.rowItem}>
            <Controller
              control={control}
              name="brand"
              render={({ field: { onChange, onBlur, value } }) => <TextField label={t('shared.brand')} optional value={value} onChangeText={onChange} onBlur={onBlur} />}
            />
          </View>
          <View style={styles.rowItem}>
            <Controller
              control={control}
              name="condition"
              render={({ field: { onChange, onBlur, value } }) => <TextField label={t('shared.condition')} optional value={value} onChangeText={onChange} onBlur={onBlur} />}
            />
          </View>
        </View>

        <Controller
          control={control}
          name="deliveryDays"
          render={({ field: { onChange, onBlur, value } }) => (
            <TextField
              label={t('form.deliveryDays')}
              optional
              numeric
              keyboardType="number-pad"
              value={value}
              onChangeText={text => onChange(digitsOnly(text))}
              onBlur={onBlur}
              error={errors.deliveryDays?.message}
            />
          )}
        />

        <Controller
          control={control}
          name="specifications"
          render={({ field: { onChange, value } }) => (
            <View style={styles.group}>
              <Text style={styles.helper}>{t('form.specifications')}</Text>
              {value.map((spec, index) => (
                <View key={index} style={styles.row}>
                  <View style={styles.rowItem}>
                    <TextField
                      label={t('form.specLabel', { number: index + 1 })}
                      value={spec.label}
                      maxLength={40}
                      onChangeText={label => onChange(value.map((row, i) => (i === index ? { ...row, label } : row)))}
                    />
                  </View>
                  <View style={styles.rowItem}>
                    <TextField
                      label={t('form.specValue', { number: index + 1 })}
                      value={spec.value}
                      maxLength={80}
                      onChangeText={text => onChange(value.map((row, i) => (i === index ? { ...row, value: text } : row)))}
                    />
                  </View>
                </View>
              ))}
              {errors.specifications?.message ? <Text style={styles.problem}>{errors.specifications.message}</Text> : null}
              {value.length < MAX_SPECIFICATIONS ? (
                <Button label={t('form.addSpec')} variant="quiet" size="sm" fullWidth={false} onPress={() => onChange([...value, { label: '', value: '' }])} />
              ) : null}
            </View>
          )}
        />

        {canLinkProduct ? (
          <Controller
            control={control}
            name="inventoryProductId"
            render={({ field: { onChange, value } }) => (
              <View style={styles.group}>
                <SelectField
                  label={t('form.linkedProduct')}
                  // Shown when the linked product is not among the choices: inactive, or the list did not load.
                  placeholder={products.isError ? t('form.linkedProductPlaceholder') : t('form.inactiveProduct')}
                  value={value ?? NO_PRODUCT}
                  options={productOptions}
                  onSelect={id => onChange(id === NO_PRODUCT ? null : id)}
                  loading={products.isPending}
                  error={products.isError ? t('form.productsFailed') : undefined}
                />
                <Text style={styles.helper}>{t('form.linkHelper')}</Text>
              </View>
            )}
          />
        ) : null}
        </>
      ) : null}
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, typography }: Theme) {
  return StyleSheet.create({
    form: { gap: 0 },
    heading: { ...typography.title, color: colors.ink, marginBottom: space[3] },
    group: { gap: space[2], marginBottom: space[4] },
    row: { flexDirection: 'row', gap: space[3] },
    rowItem: { flex: 1 },
    helper: { ...typography.caption, color: colors.ink2 },
    problem: { ...typography.caption, color: colors.status.danger.ink },
  });
}
