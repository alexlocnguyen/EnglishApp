import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps } from 'react-native';

// Keep focus and touch targets consistent for icon-only and text actions.
export function SpeakingButton({ label, tooltip, style, children, ...props }: PressableProps & {
  label: string; tooltip?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [held, setHeld] = useState(false);
  return <Pressable {...props} accessibilityRole="button" accessibilityLabel={label}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
    onLongPress={tooltip ? () => setHeld(true) : undefined} onPressOut={() => setHeld(false)}
    style={state => [styles.target, typeof style === 'function' ? style(state) : style,
      state.pressed && styles.pressed, focused && styles.focus, tooltip && (focused || hovered || held) && styles.raised]}>
    {children as React.ReactNode}
    {tooltip && (focused || hovered || held) && <View pointerEvents="none" style={styles.bubble}>
      <Text style={styles.tip}>{label}</Text>
    </View>}
  </Pressable>;
}

const styles = StyleSheet.create({
  target: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 10 },
  pressed: { opacity: 0.88 },
  focus: { outlineColor: '#578508', outlineStyle: 'solid', outlineWidth: 3, outlineOffset: -3 },
  raised: { zIndex: 10 },
  bubble: { position: 'absolute', right: 0, top: '100%', width: 124, padding: 7, backgroundColor: '#fff', borderRadius: 6, zIndex: 4 },
  tip: { color: '#17234e', fontSize: 12, textAlign: 'center' },
});
