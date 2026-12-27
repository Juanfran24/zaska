import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { useNavigateOnce } from '@/components/use-navigate-once';
import { modes } from '@/modes';
import { playFeedback } from '@/services/feedback';
import { useWheelLists, wheelLists, type WheelList } from '@/services/wheel-lists';
import { colors, radii, spacing, touchTarget } from '@/theme';

const mode = modes.wheel;

function openEditor(id: string) {
  router.push({ pathname: '/wheel-lists/[id]', params: { id } });
}

function confirmRemoval(list: WheelList) {
  Alert.alert(`¿Borrar "${list.name}"?`, 'No se puede deshacer.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Borrar', style: 'destructive', onPress: () => wheelLists.remove(list.id) },
  ]);
}

interface ListCardProps {
  list: WheelList;
  selected: boolean;
  navigateOnce: (navigate: () => void) => void;
}

function ListCard({ list, selected, navigateOnce }: ListCardProps) {
  const choose = () =>
    navigateOnce(() => {
      playFeedback('select');
      wheelLists.select(list.id);
      router.back();
    });

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={`${list.name}, ${list.options.length} opciones`}
        onPress={choose}
        style={({ pressed }) => [
          styles.choice,
          pressed && styles.pressed,
          selected && styles.selected,
        ]}
      >
        <Text variant="label" tone={selected ? 'onAccent' : 'primary'}>
          {list.name}
        </Text>
        <Text variant="caption" tone={selected ? 'onAccent' : 'secondary'} numberOfLines={2}>
          {`${list.options.length} opciones: ${list.options.join(' · ')}`}
        </Text>
      </Pressable>
      <View style={styles.actions}>
        {!list.builtIn && (
          <Button
            label="Editar"
            variant="ghost"
            onPress={() => navigateOnce(() => openEditor(list.id))}
          />
        )}
        <Button
          label="Duplicar"
          variant="ghost"
          accessibilityHint={`Crea una copia editable de ${list.name}`}
          onPress={() => navigateOnce(() => openEditor(wheelLists.duplicate(list.id).id))}
        />
        {!list.builtIn && (
          <Button label="Borrar" variant="ghost" onPress={() => confirmRemoval(list)} />
        )}
      </View>
    </View>
  );
}

export function WheelListsScreen() {
  const { lists, selected, hasUnreadableData } = useWheelLists();
  const navigateOnce = useNavigateOnce();

  return (
    <Screen title="Listas" accent={mode.accent}>
      <ScrollView contentContainerStyle={styles.content}>
        {hasUnreadableData && (
          <Text tone="secondary">
            No pudimos leer todas tus listas guardadas. El original sigue en el teléfono.
          </Text>
        )}
        <View accessibilityRole="radiogroup" style={styles.lists}>
          {lists.map((list) => (
            <ListCard
              key={list.id}
              list={list}
              selected={list.id === selected.id}
              navigateOnce={navigateOnce}
            />
          ))}
        </View>
      </ScrollView>
      <Button
        label="Nueva lista"
        variant="secondary"
        onPress={() => navigateOnce(() => openEditor('new'))}
        style={styles.create}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingBottom: spacing.lg },
  lists: { gap: spacing.md },
  card: {
    borderRadius: radii.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  choice: {
    minHeight: touchTarget,
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  pressed: { backgroundColor: colors.surfaceRaised },
  selected: { backgroundColor: mode.accent },
  actions: { flexDirection: 'row', flexWrap: 'wrap' },
  create: { marginTop: spacing.md },
});
