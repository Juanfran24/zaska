import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import type { StrawOutcome, StrawsRound } from '@/core/straws';
import { spacing } from '@/theme';

import { layOutBoard } from './board-layout';
import { Straw } from './straw';

export interface BoardProps {
  round: StrawsRound;
  /** Cambia en cada ronda, para que las pajitas empiecen de cero. */
  roundId: number;
  isOver: boolean;
  onGrab: () => void;
  onDraw: (index: number) => StrawOutcome | undefined;
}

/** Hueco para que una pajita de la primera fila suba sin que el desplazamiento la recorte. */
const headroom = 90;

export function Board({ round, roundId, isOver, onGrab, onDraw }: BoardProps) {
  const [size, setSize] = useState<{ width: number; height: number }>();

  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setSize({ width, height });
  };

  const layout = size && layOutBoard(round.straws.length, size.width, size.height);
  const rows = layout?.rows.map((indexes) => (
    <View key={indexes[0]} style={[styles.row, layout.scrolls && styles.scrollingRow]}>
      {indexes.map((index, column) => {
        const straw = round.straws[index];
        return (
          <Straw
            key={`${roundId}-${index}`}
            index={index}
            pitch={layout.pitch}
            rowHeight={layout.rowHeight}
            outcome={straw?.drawn ? straw.outcome : undefined}
            disabled={isOver}
            isFirstInRow={column === 0}
            isLastInRow={column === indexes.length - 1}
            onGrab={onGrab}
            onDraw={onDraw}
          />
        );
      })}
    </View>
  ));

  return (
    <View style={styles.root} onLayout={measure}>
      {layout?.scrolls ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator
          indicatorStyle="white"
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
        >
          <View>{rows}</View>
        </ScrollView>
      ) : (
        rows
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center' },
  row: { flexDirection: 'row', justifyContent: 'center' },
  scrollingRow: { justifyContent: 'flex-start' },
  // Llega a los bordes de la pantalla: cortar en el margen parecería un fallo.
  scroll: {
    position: 'absolute',
    top: -headroom,
    bottom: 0,
    left: -spacing.lg,
    right: -spacing.lg,
  },
  scrollContent: { paddingTop: headroom, paddingHorizontal: spacing.lg, alignItems: 'center' },
});
