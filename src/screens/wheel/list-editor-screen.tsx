import { router, usePreventRemove } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput,
  type TextInputInstance,
} from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { modes } from '@/modes';
import {
  findListIssue,
  parseOptions,
  wheelListLimits,
  wheelLists,
  type WheelListIssue,
} from '@/services/wheel-lists';
import { colors, radii, spacing, touchTarget, typography } from '@/theme';

const mode = modes.wheel;

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function describeIssue(issue: WheelListIssue): string {
  switch (issue.kind) {
    case 'blank-name':
      return 'Falta el nombre de la lista.';
    case 'long-name':
      return `El nombre no puede pasar de ${wheelListLimits.maxNameLength} letras.`;
    case 'too-few-options':
      return `${issue.missing === 1 ? 'Falta' : 'Faltan'} ${plural(issue.missing, 'opción', 'opciones')}.`;
    case 'too-many-options':
      return `${issue.extra === 1 ? 'Sobra' : 'Sobran'} ${plural(issue.extra, 'opción', 'opciones')}. Caben ${wheelListLimits.maxOptions}.`;
    case 'long-option':
      return `Acorta "${issue.option.slice(0, 24)}…": máximo ${wheelListLimits.maxOptionLength} letras.`;
  }
}

export interface WheelListEditorScreenProps {
  /** Sin id, crea una lista. */
  listId?: string;
}

export function WheelListEditorScreen({ listId }: WheelListEditorScreenProps) {
  // Se lee una vez: guardar o borrar no debe cambiar lo que hay escrito.
  const [original] = useState(() => {
    const list = listId === undefined ? undefined : wheelLists.findList(listId);
    return list?.builtIn ? undefined : list;
  });
  const [name, setName] = useState(original?.name ?? '');
  const [optionsText, setOptionsText] = useState(original?.options.join('\n') ?? '');
  const [isLeaving, setIsLeaving] = useState(false);
  const optionsInput = useRef<TextInputInstance>(null);

  const draft = { name, options: parseOptions(optionsText) };
  const issue = findListIssue(draft);
  const hasChanges =
    name.trim() !== (original?.name ?? '') ||
    draft.options.join('\n') !== (original?.options.join('\n') ?? '');

  const allowLeaving = usePreventRemove(hasChanges && !isLeaving, ({ repeat }) => {
    Alert.alert('¿Salir sin guardar?', 'Se pierde lo que cambiaste.', [
      { text: 'Seguir editando', style: 'cancel' },
      {
        text: 'Salir',
        style: 'destructive',
        onPress: () => {
          setIsLeaving(true);
          repeat();
        },
      },
    ]);
  });

  const save = () => {
    const saved = original ? wheelLists.update(original.id, draft) : wheelLists.create(draft);
    wheelLists.select(saved.id);
    setIsLeaving(true);
    allowLeaving();
    router.dismissTo('/wheel');
  };

  if (listId !== undefined && !original) {
    return (
      <Screen title="Lista" accent={mode.accent}>
        <Text tone="secondary">Esta lista ya no existe.</Text>
      </Screen>
    );
  }

  return (
    <Screen title={original ? 'Editar lista' : 'Nueva lista'} accent={mode.accent}>
      {/* Con edge-to-edge, Android no encoge la ventana al abrir el teclado. */}
      <KeyboardAvoidingView behavior="padding" style={styles.keyboard}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text variant="label">Nombre</Text>
          <TextInput
            accessibilityLabel="Nombre de la lista"
            value={name}
            onChangeText={setName}
            autoFocus={!original}
            maxLength={wheelListLimits.maxNameLength}
            placeholder="Quién lava los platos"
            placeholderTextColor={colors.textSecondary}
            selectionColor={mode.accent}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => optionsInput.current?.focus()}
            style={styles.input}
          />
          <Text variant="label" style={styles.optionsLabel}>
            Opciones, una por línea
          </Text>
          <TextInput
            ref={optionsInput}
            accessibilityLabel="Opciones, una por línea"
            value={optionsText}
            onChangeText={setOptionsText}
            multiline
            placeholder={'Ana\nLuis\nEl que llegue tarde'}
            placeholderTextColor={colors.textSecondary}
            selectionColor={mode.accent}
            style={[styles.input, styles.options]}
          />
        </ScrollView>
        <Text
          variant="caption"
          tone={issue ? 'primary' : 'secondary'}
          accessibilityLiveRegion="polite"
          style={styles.status}
        >
          {issue
            ? describeIssue(issue)
            : `${draft.options.length} de ${wheelListLimits.maxOptions} opciones`}
        </Text>
        <Button
          label="Guardar y usar"
          accent={mode.accent}
          disabled={issue !== null}
          onPress={save}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  keyboard: { flex: 1 },
  form: { flexGrow: 1, gap: spacing.sm },
  input: {
    ...typography.body,
    // Con lineHeight, Android recorta el texto de una sola línea al ampliar la letra.
    lineHeight: undefined,
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    color: colors.text,
  },
  optionsLabel: { marginTop: spacing.md },
  options: { flex: 1, minHeight: 140, textAlignVertical: 'top' },
  status: { paddingVertical: spacing.md },
});
