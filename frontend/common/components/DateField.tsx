// A date chosen from the phone's own calendar (U6), so nobody types one. The value is "YYYY-MM-DD", or empty.
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarDays, CircleAlert } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCommonText } from '../../config/commonText';
import { type Theme, useTheme } from '../../theme';
import { formatDay } from '../../utils/dates';
import { Button } from './Button';

export interface DateFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
  error?: string;
}

// The calendar works in the phone's own day, so the parts are read and written locally, never through UTC.
function toLocalDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return year && month && day ? new Date(year, month - 1, day) : new Date();
}

function toValue(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function DateField({ label, value, onChange, optional = false, error }: DateFieldProps) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useCommonText();
  const name = optional ? t('date.optionalLabel', { label }) : label;
  const shown = value ? formatDay(value) : t('date.choose');

  const open = () =>
    DateTimePickerAndroid.open({
      value: toLocalDate(value),
      mode: 'date',
      onValueChange: (_event, date) => onChange(toValue(date)),
    });

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{theme.fitText(name)}</Text>
      <Pressable
        style={[styles.field, error ? styles.fieldError : undefined]}
        onPress={open}
        android_ripple={{ color: theme.colors.ripple }}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${shown}`}
        accessibilityHint={error}
      >
        <Text style={value ? styles.value : styles.placeholder}>{shown}</Text>
        <CalendarDays color={theme.colors.ink2} size={theme.size.iconMd} />
      </Pressable>
      {value && optional ? <Button label={t('date.clear', { label })} variant="quiet" size="sm" fullWidth={false} onPress={() => onChange('')} /> : null}
      {error ? (
        <View style={styles.errorRow} accessibilityLiveRegion="polite">
          <CircleAlert color={theme.colors.status.danger.mark} size={theme.size.iconSm} />
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

// The same box as TextField and SelectField.
function makeStyles({ colors, space, typography, borders, components }: Theme) {
  return StyleSheet.create({
    container: { marginBottom: space[4], gap: space[2] },
    label: { ...typography.label, color: colors.ink },
    field: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: components.input.gap,
      minHeight: components.input.height,
      paddingHorizontal: components.input.paddingX,
      borderWidth: borders.control,
      borderColor: colors.lineStrong,
      borderRadius: components.input.radius,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    fieldError: { borderColor: colors.status.danger.mark },
    value: { ...typography.bodyLg, color: colors.ink },
    placeholder: { ...typography.bodyLg, color: colors.ink3 },
    errorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[1] },
    error: { ...typography.caption, flex: 1, color: colors.status.danger.mark },
  });
}
