import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/text';
import { playFeedback } from '@/services/feedback';
import { setSetting, useSetting, type SettingName } from '@/services/settings';
import { colors, radii, spacing, touchTarget } from '@/theme';

interface SettingSwitchProps {
  name: SettingName;
  label: string;
}

export function SettingSwitch({ name, label }: SettingSwitchProps) {
  const enabled = useSetting(name);

  const toggle = () => {
    const next = !enabled;
    setSetting(name, next);
    // Tras guardar, para que el ajuste nuevo decida: al encender el sonido se oye el zas y al
    // encender la vibración se nota un toque, que no suena. Lo recién apagado ya no responde.
    playFeedback(name === 'sound' && next ? 'win' : 'tap');
  };

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: enabled }}
      onPress={toggle}
      style={({ pressed }) => [styles.control, pressed && styles.pressed]}
    >
      <View style={[styles.track, enabled && styles.trackOn]}>
        <View style={[styles.knob, enabled && styles.knobOn]} />
      </View>
      <Text variant="caption" tone={enabled ? 'primary' : 'secondary'} style={styles.label}>
        {label}
      </Text>
    </Pressable>
  );
}

const knob = 14;

const styles = StyleSheet.create({
  control: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    // El fondo al pulsar respira sin mover el interruptor del margen.
    marginHorizontal: -spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderCurve: 'continuous',
  },
  label: { flexShrink: 1 },
  pressed: { backgroundColor: colors.surfaceRaised },
  track: {
    width: 40,
    padding: spacing.xs,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radii.full,
  },
  trackOn: { borderColor: colors.text, backgroundColor: colors.text },
  knob: {
    width: knob,
    height: knob,
    borderRadius: radii.full,
    backgroundColor: colors.border,
  },
  knobOn: { alignSelf: 'flex-end', backgroundColor: colors.onAccent },
});
