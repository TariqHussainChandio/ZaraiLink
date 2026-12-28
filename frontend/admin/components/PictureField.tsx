// A picture an admin chooses for a banner or a category: what is there now, and the buttons to change it.
import { Camera, X } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Photo } from '../../common/components';
import { type Theme, useTheme } from '../../theme';
import { pickFromLibrary, type PickedPhoto } from '../../utils/photoPicker';
import { useAdminText } from '../i18n/translations';

export function PictureField({ uri, onPick, onRemove, disabled }: { uri: string | null; onPick: (photo: PickedPhoto) => void; onRemove?: () => void; disabled?: boolean }) {
  const theme = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const t = useAdminText();
  const choose = async () => {
    const [photo] = await pickFromLibrary();
    if (photo) onPick(photo);
  };
  return (
    <View style={styles.field}>
      {uri ? <Photo uri={uri} style={styles.picture} accessibilityLabel={t('picture.current')} /> : null}
      <Button label={uri ? t('picture.change') : t('picture.choose')} icon={Camera} variant="secondary" disabled={disabled} onPress={choose} />
      {uri && onRemove ? <Button label={t('picture.remove')} icon={X} variant="quiet" disabled={disabled} onPress={onRemove} /> : null}
    </View>
  );
}

// Builds the styles from the theme.
function makeStyles({ colors, space, size, radius }: Theme) {
  return StyleSheet.create({
    field: { gap: space[2] },
    picture: { width: '100%', height: size.cardImage, borderRadius: radius.lg, backgroundColor: colors.surfaceSunken },
  });
}
