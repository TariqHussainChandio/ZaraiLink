// The ZaraiLink mark (D29, "Furrow Z"): a Z drawn as one ploughed furrow, with a seed beside it.
import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '../../theme';
import { logoArt } from '../../theme/artwork';

/** The logo at `size` points square. The same geometry makes the launcher and splash images (scripts/gen_app_icons.py):
 * change both together. Decorative: the words beside it carry the name. */
export function LogoMark({ size }: { size: number }) {
  const { colors } = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${logoArt.canvas} ${logoArt.canvas}`}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Rect width={logoArt.canvas} height={logoArt.canvas} rx={logoArt.corner} fill={colors.logo.ground} />
      <Path
        d={logoArt.furrow}
        stroke={colors.logo.mark}
        strokeWidth={logoArt.stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <Circle cx={logoArt.seed.x} cy={logoArt.seed.y} r={logoArt.seed.radius} fill={colors.logo.seed} />
    </Svg>
  );
}
