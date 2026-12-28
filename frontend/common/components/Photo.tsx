// A public marketplace photo from the network: cached on the phone and faded in as it arrives.
import { Image, type ImageProps } from 'expo-image';
import React from 'react';
import { useTheme } from '../../theme';

export type PhotoProps = Omit<ImageProps, 'source'> & { uri: string };

/** For listing photos only. Private pictures (chat, documents, plant scans) stay on React Native's Image, so this
 * component's disk cache never holds them. */
export function Photo({ uri, ...rest }: PhotoProps) {
  const theme = useTheme();
  // recyclingKey clears the old picture when a list reuses this view for another row.
  return <Image source={{ uri }} recyclingKey={uri} contentFit="cover" transition={theme.motion.duration.base} {...rest} />;
}
