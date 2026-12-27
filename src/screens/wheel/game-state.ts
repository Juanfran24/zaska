export interface WheelEntry {
  /** Posición en la lista original: dos opciones pueden tener el mismo texto. */
  readonly id: number;
  readonly text: string;
}

/** Por qué no hay giro en marcha ni resultado a la vista. */
export type IdleReason = 'ready' | 'too-weak' | 'braked';

export type WheelGameState = {
  /** Todas las opciones de la lista. La partida nunca la modifica. */
  readonly all: readonly WheelEntry[];
  /** Las que siguen en el disco, en orden de porción. */
  readonly entries: readonly WheelEntry[];
} & (
  | { readonly phase: 'idle'; readonly reason: IdleReason }
  | { readonly phase: 'spinning' }
  | { readonly phase: 'result'; readonly winner: WheelEntry }
  /** Solo queda una opción: no hay nada que sortear. */
  | { readonly phase: 'last'; readonly winner: WheelEntry }
);

export type WheelGameAction =
  | { readonly type: 'spin' }
  | { readonly type: 'stop'; readonly slice: number }
  | { readonly type: 'interrupt'; readonly reason: IdleReason }
  | { readonly type: 'removeWinner' }
  | { readonly type: 'restore' };

export function createWheelGame(options: readonly string[]): WheelGameState {
  const all = options.map((text, id) => ({ id, text }));
  return { all, entries: all, phase: 'idle', reason: 'ready' };
}

export function wheelGameReducer(state: WheelGameState, action: WheelGameAction): WheelGameState {
  const { all, entries } = state;
  switch (action.type) {
    case 'spin':
      return entries.length > 1 ? { all, entries, phase: 'spinning' } : state;

    case 'stop': {
      const winner = entries[action.slice];
      if (state.phase !== 'spinning' || !winner) return state;
      return { all, entries, phase: 'result', winner };
    }

    case 'interrupt':
      return entries.length > 1 ? { all, entries, phase: 'idle', reason: action.reason } : state;

    case 'removeWinner': {
      if (state.phase !== 'result') return state;
      const remaining = entries.filter((entry) => entry !== state.winner);
      const [last, ...others] = remaining;
      if (last && others.length === 0) {
        return { all, entries: remaining, phase: 'last', winner: last };
      }
      return { all, entries: remaining, phase: 'spinning' };
    }

    case 'restore':
      return { all, entries: all, phase: 'idle', reason: 'ready' };
  }
}
