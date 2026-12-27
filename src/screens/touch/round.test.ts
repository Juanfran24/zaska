import { minimumParticipants, type SelectionRule } from '@/core/selection';

import {
  createRound,
  disposeRound,
  dropAllFingers,
  MAX_FINGERS,
  restartRound,
  revealOutcome,
  touchesCancel,
  touchesDown,
  touchesEnd,
  touchesMove,
  type Round,
} from './round';

interface MockAnimation {
  readonly target: number;
  readonly delay: number;
  readonly loops: boolean;
  readonly callback?: (finished: boolean) => void;
}

class MockMutable {
  private running: { timer?: ReturnType<typeof setTimeout>; animation: MockAnimation } | null =
    null;
  private value: unknown;
  constructor(initial: unknown) {
    this.value = initial;
  }
  get = () => this.value;
  set = (next: unknown) => {
    this.cancel();
    if (typeof next !== 'object' || next === null || !('target' in next)) {
      this.value = next;
      return;
    }
    const animation = next as MockAnimation;
    if (animation.loops) {
      this.running = { animation };
      return;
    }
    const timer = setTimeout(() => {
      this.running = null;
      this.value = animation.target;
      animation.callback?.(true);
    }, animation.delay);
    this.running = { timer, animation };
  };
  cancel = () => {
    const { running } = this;
    this.running = null;
    clearTimeout(running?.timer);
    running?.animation.callback?.(false);
  };
  isAnimating = () => this.running !== null;
}

/** Reanimated no arranca en Node: aquí las animaciones son temporizadores que acaban en su meta. */
jest.mock('react-native-reanimated', () => {
  const curve = () => 0;
  return {
    Easing: { bezier: () => curve, linear: curve },
    cubicBezier: () => curve,
    ReduceMotion: { Never: 'never' },
    makeMutable: (value: unknown) => new MockMutable(value),
    cancelAnimation: (value: MockMutable) => value.cancel(),
    withTiming: (
      target: number,
      config: { duration: number },
      callback?: MockAnimation['callback'],
    ) => ({ target, delay: config.duration, loops: false, callback }),
    withSpring: (target: number, config: { duration: number }) => ({
      target,
      delay: config.duration,
      loops: false,
    }),
    withDelay: (delay: number, animation: MockAnimation) => ({
      ...animation,
      delay: animation.delay + delay,
    }),
    withRepeat: (animation: MockAnimation) => ({ ...animation, loops: true }),
  };
});

const winnerRule: SelectionRule = { kind: 'winner' };
const settleMs = 1000;
const countdownMs = 1500;
const holdMs = 1000;

/** Simula los avisos nativos: `touches` lleva siempre todos los dedos apoyados. */
function setup(rule: SelectionRule = winnerRule, reducedMotion = false) {
  const round = createRound(reducedMotion, rule);
  const pressed = new Map<number, { x: number; y: number }>();
  const touch = (id: number) => {
    const { x, y } = pressed.get(id) ?? { x: 0, y: 0 };
    return { id, x, y, absoluteX: x, absoluteY: y };
  };
  const all = () => [...pressed.keys()].map(touch);
  return {
    round,
    down: (...ids: number[]) =>
      ids.forEach((id) => {
        pressed.set(id, { x: id * 10, y: id * 10 });
        touchesDown(round, all());
      }),
    move: (id: number, x: number, y: number) => {
      pressed.set(id, { x, y });
      touchesMove(round, [touch(id)]);
    },
    up: (...ids: number[]) =>
      ids.forEach((id) => {
        const lifted = touch(id);
        pressed.delete(id);
        touchesEnd(round, [lifted]);
      }),
    cancel: () => {
      const cancelled = all();
      pressed.clear();
      touchesCancel(round, cancelled);
    },
    loseUpEvent: (id: number) => pressed.delete(id),
  };
}

const phase = (round: Round) => round.state.get().phase;
const fingers = (round: Round) => round.state.get().fingers;
const isAnimating = (value: unknown) => (value as { isAnimating: () => boolean }).isAnimating();

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('formar el grupo', () => {
  it('espera al mínimo de cada regla', () => {
    const rules: SelectionRule[] = [winnerRule, { kind: 'order' }, { kind: 'teams', teams: 4 }];
    for (const rule of rules) {
      const { round, down } = setup(rule);
      const minimum = minimumParticipants(rule);
      for (let id = 0; id < minimum - 1; id++) down(id);
      jest.advanceTimersByTime(10_000);
      expect(phase(round)).toBe('waiting');
      down(minimum);
      expect(phase(round)).toBe('settling');
    }
  });

  it('resuelve tras 1 s de calma y 1,5 s de cuenta atrás', () => {
    const { round, down } = setup();
    down(0, 1);
    jest.advanceTimersByTime(settleMs - 1);
    expect(phase(round)).toBe('settling');
    jest.advanceTimersByTime(1);
    expect(phase(round)).toBe('countdown');
    jest.advanceTimersByTime(countdownMs - 1);
    expect(phase(round)).toBe('countdown');
    jest.advanceTimersByTime(1);
    expect(phase(round)).toBe('result');
    expect(fingers(round)).toEqual([0, 1]);
  });

  it('empieza de cero si alguien entra o sale, también durante la cuenta atrás', () => {
    const { round, down, up } = setup();
    down(0, 1);
    jest.advanceTimersByTime(settleMs + countdownMs - 1);
    down(2);
    expect(phase(round)).toBe('settling');
    expect(round.countdown.get()).toBe(0);
    jest.advanceTimersByTime(settleMs + countdownMs - 1);
    expect(phase(round)).toBe('countdown');
    up(1);
    expect(phase(round)).toBe('settling');
    up(2);
    expect(phase(round)).toBe('waiting');
    jest.advanceTimersByTime(10_000);
    expect(phase(round)).toBe('waiting');
  });

  it('no la reinicia un dedo que se mueve', () => {
    const { round, down, move } = setup();
    down(0, 1);
    jest.advanceTimersByTime(settleMs);
    move(1, 200, 300);
    expect(phase(round)).toBe('countdown');
    expect([round.slots[1]?.x.get(), round.slots[1]?.y.get()]).toEqual([200, 300]);
  });

  it('acepta ids no contiguos y mayores que el número de huecos', () => {
    const { round, down, move, up } = setup();
    down(3, 41, 7);
    expect(fingers(round)).toEqual([0, 1, 2]);
    up(41);
    expect(fingers(round)).toEqual([0, 2]);
    move(7, 5, 6);
    expect(round.slots[2]?.x.get()).toBe(5);
    down(99);
    expect(fingers(round)).toEqual([0, 1, 2]);
  });

  it('deja fuera al undécimo dedo sin reiniciar, y lo admite cuando hay hueco', () => {
    const { round, down, move, up } = setup();
    down(...Array.from({ length: MAX_FINGERS }, (_, id) => id));
    jest.advanceTimersByTime(settleMs);
    down(10);
    expect(phase(round)).toBe('countdown');
    up(4);
    expect(fingers(round)).toHaveLength(MAX_FINGERS - 1);
    move(10, 1, 1);
    expect(fingers(round)).toHaveLength(MAX_FINGERS);
  });

  it('suelta un hueco cuyo aviso de salida se perdió', () => {
    const { round, down, loseUpEvent } = setup();
    down(0, 1);
    loseUpEvent(0);
    down(2);
    expect(fingers(round)).toHaveLength(2);
  });

  it.each(['el sistema roba el gesto', 'la app pierde el foco'])(
    'vuelve a esperar si %s',
    (why) => {
      const { round, down, cancel } = setup();
      down(0, 1, 2);
      jest.advanceTimersByTime(settleMs + 500);
      if (why === 'la app pierde el foco') dropAllFingers(round);
      else cancel();
      expect(phase(round)).toBe('waiting');
      expect(fingers(round)).toEqual([]);
      expect(isAnimating(round.pulse)).toBe(false);
      jest.advanceTimersByTime(10_000);
      expect(phase(round)).toBe('waiting');
    },
  );

  it('avisa si el sistema cancela a un grupo grande, hasta el siguiente toque', () => {
    const small = setup();
    small.down(0, 1, 2, 3);
    small.cancel();
    expect(small.round.state.get().crowded).toBe(false);

    const { round, down, cancel } = setup();
    down(0, 1, 2, 3, 4);
    cancel();
    expect(round.state.get()).toMatchObject({ phase: 'waiting', fingers: [], crowded: true });
    down(0);
    expect(round.state.get().crowded).toBe(false);
  });
});

describe('resultado', () => {
  function resolved(rule: SelectionRule = winnerRule) {
    const game = setup(rule);
    game.down(0, 1, 2);
    jest.advanceTimersByTime(settleMs + countdownMs);
    revealOutcome(game.round, { kind: 'winner', winner: 1 });
    return game;
  }

  it('sigue en pantalla aunque se levanten, se muevan o se cancelen los dedos', () => {
    const { round, move, up, cancel } = resolved();
    up(0);
    move(1, 50, 60);
    cancel();
    dropAllFingers(round);
    jest.advanceTimersByTime(10_000);
    expect(phase(round)).toBe('result');
    expect(fingers(round)).toEqual([0, 1, 2]);
    expect(round.state.get().positions).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 20, y: 20 },
    ]);
    expect(round.slots[1]?.x.get()).toBe(10);
    expect(round.slots.slice(0, 3).map((slot) => slot.presence.get())).toEqual([1, 1, 1]);
    expect(round.slots[1]?.pop.get()).toBe(1);
  });

  it('ignora a quien llega tarde y después empieza con un toque nuevo', () => {
    const { round, down, up } = resolved();
    down(8);
    expect(phase(round)).toBe('result');
    up(0, 1, 2, 8);
    jest.advanceTimersByTime(holdMs);
    down(5);
    expect(phase(round)).toBe('waiting');
    expect(fingers(round)).toEqual([0]);
    expect(round.slots.map((slot) => slot.pop.get())).toEqual(Array(MAX_FINGERS).fill(0));
    expect([round.dim.get(), round.flood.get()]).toEqual([0, 0]);
    expect(round.slots[1]?.presence.get()).toBe(0);
  });

  it('no se reinicia por los dedos que siguen apoyados, y "Otra vez" cuenta con ellos', () => {
    const { round, move, up } = resolved();
    up(0);
    jest.advanceTimersByTime(60_000);
    move(1, 80, 90);
    move(2, 10, 20);
    expect(phase(round)).toBe('result');
    restartRound(round, { kind: 'order' });
    expect(round.state.get()).toMatchObject({
      phase: 'settling',
      rule: { kind: 'order' },
      fingers: [1, 2],
    });
  });

  it('descarta una revelación que llega cuando la ronda ya es otra', () => {
    const game = setup();
    game.down(0, 1);
    jest.advanceTimersByTime(settleMs + countdownMs);
    restartRound(game.round, winnerRule);
    revealOutcome(game.round, { kind: 'winner', winner: 0 });
    jest.advanceTimersByTime(500);
    expect(game.round.flood.get()).toBe(0);
  });

  it('detiene el pulso y lo recupera en la ronda siguiente', () => {
    const { round } = resolved();
    expect(isAnimating(round.pulse)).toBe(false);
    restartRound(round, winnerRule);
    expect(isAnimating(round.pulse)).toBe(true);
  });

  it('sale uno a uno en Orden', () => {
    const { round } = resolved({ kind: 'order' });
    restartRound(round, { kind: 'order' });
    jest.advanceTimersByTime(settleMs + countdownMs);
    revealOutcome(round, { kind: 'order', order: [2, 0, 1] });
    jest.advanceTimersByTime(500);
    expect(round.slots.slice(0, 3).map((slot) => slot.pop.get())).toEqual([0, 0, 1]);
    jest.advanceTimersByTime(140);
    expect(round.slots.slice(0, 3).map((slot) => slot.pop.get())).toEqual([1, 1, 1]);
  });
});

describe('ciclo de vida', () => {
  it('no deja nada en marcha al desmontar a mitad de la cuenta atrás', () => {
    const { round, down } = setup();
    down(0, 1);
    jest.advanceTimersByTime(settleMs + 200);
    disposeRound(round);
    expect(jest.getTimerCount()).toBe(0);
    expect(isAnimating(round.pulse)).toBe(false);
    expect(phase(round)).toBe('countdown');
  });

  it('mantiene los tiempos y prescinde del pulso con reducir movimiento', () => {
    const { round, down } = setup(winnerRule, true);
    down(0, 1);
    expect(isAnimating(round.pulse)).toBe(false);
    jest.advanceTimersByTime(settleMs + countdownMs);
    expect(phase(round)).toBe('result');
  });
});
