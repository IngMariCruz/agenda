import type { StyleProp, ViewStyle } from 'react-native';

/** React Native Web añade `hovered` al estado de Pressable; los tipos de RN no lo incluyen. */
export type HoverState = { pressed: boolean; hovered?: boolean };

export const hv =
  (fn: (s: HoverState) => StyleProp<ViewStyle>) =>
  (s: { pressed: boolean }): StyleProp<ViewStyle> =>
    fn(s as HoverState);
