import { createWheelGame, wheelGameReducer, type WheelGameAction } from './game-state';

function play(options: readonly string[], ...actions: WheelGameAction[]) {
  return actions.reduce(wheelGameReducer, createWheelGame(options));
}

const spinTo = (slice: number): WheelGameAction[] => [{ type: 'spin' }, { type: 'stop', slice }];
const texts = (entries: readonly { text: string }[]) => entries.map(({ text }) => text);

describe('partida de ruleta', () => {
  it('gana la porción indicada y volver a girar conserva las opciones', () => {
    const state = play(['A', 'B', 'C'], ...spinTo(1));
    expect(state).toMatchObject({ phase: 'result', winner: { text: 'B' } });
    expect(texts(wheelGameReducer(state, { type: 'spin' }).entries)).toEqual(['A', 'B', 'C']);
  });

  it('quitar solo elimina a la elegida, aunque haya textos repetidos', () => {
    const state = play(['A', 'B', 'A'], ...spinTo(2), { type: 'removeWinner' });
    expect(state.phase).toBe('spinning');
    expect(state.entries.map(({ id }) => id)).toEqual([0, 1]);
  });

  it('las porciones se cuentan sobre lo que queda', () => {
    const state = play(['A', 'B', 'C'], ...spinTo(0), { type: 'removeWinner' }, ...spinTo(0));
    expect(state).toMatchObject({ phase: 'result', winner: { text: 'B' } });
  });

  it('con una sola opción no se gira hasta restaurar', () => {
    const last = play(['A', 'B'], ...spinTo(0), { type: 'removeWinner' });
    expect(last).toMatchObject({ phase: 'last', winner: { text: 'B' } });
    expect(wheelGameReducer(last, { type: 'spin' })).toBe(last);
    expect(wheelGameReducer(last, { type: 'interrupt', reason: 'ready' })).toBe(last);

    const restored = wheelGameReducer(last, { type: 'restore' });
    expect(restored.phase).toBe('idle');
    expect(texts(restored.entries)).toEqual(['A', 'B']);
  });

  it('un giro interrumpido no da resultado, ni siquiera si el aviso de parada llega tarde', () => {
    const state = play(
      ['A', 'B'],
      { type: 'spin' },
      { type: 'interrupt', reason: 'braked' },
      { type: 'stop', slice: 0 },
    );
    expect(state).toMatchObject({ phase: 'idle', reason: 'braked' });
  });

  it('pulsar dos veces "Quitar y seguir" elimina una sola opción', () => {
    const state = play(
      ['A', 'B', 'C'],
      ...spinTo(0),
      { type: 'removeWinner' },
      { type: 'removeWinner' },
    );
    expect(state.entries).toHaveLength(2);
  });
});
