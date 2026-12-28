// The last step of a new listing (U6): what buyers will see, before it is published.
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Card, Photo, Price } from '../../components';
import { useUnitLabel } from '../../reference-data';
import { useTheme, type Theme } from '../../../theme';
import { formatAmount } from '../../../utils/money';
import { useMarketplaceText } from '../i18n/translations';
import { digitsOnly } from '../utils/digits';
import type { ListingFormInput } from './ListingFormFields';

export function ListingPreview({ values, photo }: { values: ListingFormInput; photo?: string }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useMarketplaceText();
  const unit = useUnitLabel()(values.unit);
  const place = [values.city, values.province].filter(Boolean).join(', ');
  const specifications = values.specifications.filter(row => row.label.trim() && row.value.trim());
  const days = Number(digitsOnly(values.deliveryDays) || 0);

  return (
    <Card style={styles.card}>
      {photo ? <Photo uri={photo} style={styles.photo} accessible={false} importantForAccessibility="no" /> : null}
      <Text style={styles.title} accessibilityRole="header">
        {values.title}
      </Text>
      <Price amount={Number(digitsOnly(values.price) || 0)} unit={t('shared.perUnit', { unit })} size="md" />
      <Text style={styles.line}>{`${formatAmount(Number(digitsOnly(values.quantity) || 0))} ${unit}`}</Text>
      {place ? <Text style={styles.line}>{place}</Text> : null}
      {days ? <Text style={styles.line}>{`${t('form.deliveryDays')}: ${days}`}</Text> : null}
      {values.description ? <Text style={styles.line}>{values.description}</Text> : null}
      {specifications.length > 0 ? (
        <View style={styles.specs}>
          {specifications.map(row => (
            <Text key={row.label} style={styles.line}>{`${row.label}: ${row.value}`}</Text>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, radius, size, typography }: Theme) {
  return StyleSheet.create({
    card: { gap: space[2] },
    photo: { width: '100%', height: size.artHeight, borderRadius: radius.sm, backgroundColor: colors.surfaceSunken },
    title: { ...typography.titleLg, color: colors.ink },
    line: { ...typography.body, color: colors.ink },
    specs: { gap: space[1] },
  });
}
