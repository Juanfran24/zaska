import { useKeepAwake } from 'expo-keep-awake';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Screen } from '@/components/screen';
import { SegmentedControl, type SegmentOption } from '@/components/segmented-control';
import { dieFaces, diceLimits, flipCoin, rollDice, sumDice, type DieFace } from '@/core/dice';
import { defaultRandom } from '@/core/random';
import { modes } from '@/modes';
import { spacing } from '@/theme';

import { TossGame, type TossOutcome } from './toss-game';
import { coinOrientation, dieOrientation } from './tumble';

const mode = modes.dice;

type Tool = 'dice' | 'coin';

const toolOptions: readonly SegmentOption<Tool>[] = [
  { value: 'dice', label: 'Dados' },
  { value: 'coin', label: 'Moneda' },
];

const diceLabel = (count: number) => (count === 1 ? '1 dado' : `${count} dados`);

const countOptions: readonly SegmentOption<number>[] = Array.from(
  { length: diceLimits.max - diceLimits.min + 1 },
  (_, i) => {
    const count = diceLimits.min + i;
    return { value: count, label: String(count), accessibilityLabel: diceLabel(count) };
  },
);

/** Giro sobre la mesa con el que descansa un dado, en radianes: lo justo para que no formen fila. */
const maxYaw = 0.3;

function listFaces(faces: readonly DieFace[]): string {
  return `${faces.slice(0, -1).join(', ')} y ${faces.at(-1)}`;
}

function tossDice(count: number): TossOutcome {
  const faces = rollDice(count);
  const sum = sumDice(faces);
  return {
    orientations: faces.map((face) => dieOrientation(face, maxYaw * (2 * defaultRandom() - 1))),
    headline: String(sum),
    ...(count === 1
      ? { announcement: `Sale ${sum}` }
      : {
          detail: faces.join(' + '),
          announcement: `Suma ${sum}. Salen ${listFaces(faces)}`,
        }),
  };
}

function tossCoin(): TossOutcome {
  const side = flipCoin();
  const word = side === 'heads' ? 'Cara' : 'Cruz';
  return {
    orientations: [coinOrientation(side === 'heads')],
    headline: word,
    announcement: `Sale ${word.toLowerCase()}`,
  };
}

const initialDice = dieFaces.map((face, i) =>
  dieOrientation(face, i % 2 === 0 ? maxYaw / 2 : -maxYaw / 2),
);
const initialCoin = [coinOrientation(true)];

export function DiceScreen() {
  useKeepAwake();
  const { width } = useWindowDimensions();
  const [tool, setTool] = useState<Tool>('dice');
  const [count, setCount] = useState(2);

  return (
    <Screen title={mode.title} accent={mode.accent}>
      <View style={styles.content}>
        <View style={styles.controls}>
          <SegmentedControl
            accessibilityLabel="Qué lanzar"
            options={toolOptions}
            value={tool}
            onChange={setTool}
            accent={mode.accent}
          />
          {tool === 'dice' && (
            <SegmentedControl
              accessibilityLabel="Número de dados"
              options={countOptions}
              value={count}
              onChange={setCount}
              accent={mode.accent}
              // En 320 dp, seis opciones de 48 dp solo caben sin los márgenes de la pantalla.
              style={width < 360 && styles.fullBleed}
            />
          )}
        </View>
        {tool === 'dice' ? (
          <TossGame
            key={count}
            shape="die"
            accent={mode.accent}
            initialOrientations={initialDice.slice(0, count)}
            subject={diceLabel(count)}
            toss={() => tossDice(count)}
          />
        ) : (
          <TossGame
            key="coin"
            shape="coin"
            accent={mode.accent}
            initialOrientations={initialCoin}
            subject="Moneda"
            toss={tossCoin}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, gap: spacing.lg },
  controls: { gap: spacing.sm },
  fullBleed: { marginHorizontal: -spacing.lg },
});
