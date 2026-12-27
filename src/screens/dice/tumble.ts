import type { DieFace } from '@/core/dice';
import type { RandomSource } from '@/core/random';

/**
 * Movimiento de un cuerpo lanzado sobre la mesa. El resultado llega decidido como orientación
 * final y aquí se reconstruye, hacia atrás, un vuelo que acaba en ella: en el aire la velocidad y
 * el giro son constantes, y solo cambian en cada rebote.
 *
 * Mesa: x a la derecha, y hacia el jugador, z hacia arriba. El suelo está en z = 0.
 */

export type Vec3 = readonly [x: number, y: number, z: number];
export type Quat = readonly [x: number, y: number, z: number, w: number];

export interface RestPose {
  readonly x: number;
  readonly y: number;
  readonly orientation: Quat;
}

export interface Flight {
  readonly start: number;
  readonly duration: number;
  readonly peak: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  readonly orientation: Quat;
  readonly axis: Vec3;
  /** Ángulo que gira durante el vuelo, en radianes. */
  readonly angle: number;
}

export interface Tumble {
  readonly from: RestPose;
  readonly to: RestPose;
  readonly flights: readonly Flight[];
}

export interface Pose extends RestPose {
  /** Altura del punto más bajo del cuerpo sobre la mesa. */
  readonly lift: number;
}

function multiply(a: Quat, b: Quat): Quat {
  'worklet';
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

function fromAxisAngle([x, y, z]: Vec3, angle: number): Quat {
  'worklet';
  const sin = Math.sin(angle / 2);
  return [x * sin, y * sin, z * sin, Math.cos(angle / 2)];
}

/** Las tres columnas de la matriz de giro: a dónde van los ejes del cuerpo. */
export function bodyAxes([x, y, z, w]: Quat): readonly [Vec3, Vec3, Vec3] {
  'worklet';
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ];
}

const xAxis: Vec3 = [1, 0, 0];
const yAxis: Vec3 = [0, 1, 0];
const zAxis: Vec3 = [0, 0, 1];
const quarter = Math.PI / 2;

/** Giro que pone cada cara hacia arriba, con el 1 en +z, el 2 en +y y el 3 en +x del dado. */
const faceUp: Readonly<Record<DieFace, Quat>> = {
  1: [0, 0, 0, 1],
  2: fromAxisAngle(xAxis, quarter),
  3: fromAxisAngle(yAxis, -quarter),
  4: fromAxisAngle(yAxis, quarter),
  5: fromAxisAngle(xAxis, -quarter),
  6: fromAxisAngle(xAxis, Math.PI),
};

/** Orientación en reposo con la cara hacia arriba. yaw gira el dado sobre la mesa. */
export function dieOrientation(face: DieFace, yaw = 0): Quat {
  return multiply(fromAxisAngle(zAxis, yaw), faceUp[face]);
}

export function coinOrientation(headsUp: boolean): Quat {
  return headsUp ? [0, 0, 0, 1] : fromAxisAngle(xAxis, Math.PI);
}

export interface TumbleStyle {
  /** Altura del primer vuelo, en dp. */
  readonly peak: number;
  /** Vueltas completas que da en el primer vuelo, además de las necesarias para llegar. */
  readonly turns: number;
  /** Cuánto se tumba en cada uno de los dos rebotes, en radianes. */
  readonly tilts: readonly [number, number];
  /** Una moneda gira siempre sobre el eje horizontal; un dado, sobre cualquiera. */
  readonly axis: 'horizontal' | 'free';
  /** Distancia que recorre rebotando antes de pararse, en dp. */
  readonly slide: number;
}

/** Con la misma gravedad, la altura de un vuelo es proporcional al cuadrado de su duración. */
const flightDurations = [0.62, 0.28, 0.14] as const;
const candidates = 12;

function between(min: number, max: number, random: RandomSource): number {
  return min + (max - min) * random();
}

function flatAxis(random: RandomSource): Vec3 {
  const heading = between(0, 2 * Math.PI, random);
  return [Math.cos(heading), Math.sin(heading), 0];
}

function relativeRotation(from: Quat, to: Quat): { axis: Vec3; angle: number } {
  const delta = multiply(to, [-from[0], -from[1], -from[2], from[3]]);
  // q y -q son el mismo giro: se toma el que va por el camino corto.
  const sign = delta[3] < 0 ? -1 : 1;
  const [x, y, z, w] = [delta[0] * sign, delta[1] * sign, delta[2] * sign, delta[3] * sign];
  const sin = Math.hypot(x, y, z);
  if (sin < 1e-6) return { axis: xAxis, angle: 0 };
  return { axis: [x / sin, y / sin, z / sin], angle: 2 * Math.atan2(sin, w) };
}

function chooseRotations(from: Quat, to: Quat, style: TumbleStyle, random: RandomSource) {
  const attempt = () => {
    const [secondTilt, thirdTilt] = style.tilts;
    const free = style.axis === 'free';
    const secondAxis = free ? flatAxis(random) : xAxis;
    const thirdAxis = free ? flatAxis(random) : xAxis;
    const third = multiply(fromAxisAngle(thirdAxis, -thirdTilt), to);
    const second = multiply(fromAxisAngle(secondAxis, -secondTilt), third);
    const { axis, angle } = relativeRotation(from, second);
    return {
      axis,
      rotations: [
        { orientation: from, axis, angle: angle + 2 * Math.PI * style.turns },
        { orientation: second, axis: secondAxis, angle: secondTilt },
        { orientation: third, axis: thirdAxis, angle: thirdTilt },
      ] as const,
    };
  };

  // Girar sobre el eje vertical enseñaría la misma cara todo el vuelo: se queda con el intento
  // que más voltea.
  let best = attempt();
  for (let i = 1; i < candidates && style.axis === 'free'; i++) {
    const next = attempt();
    if (Math.abs(next.axis[2]) < Math.abs(best.axis[2])) best = next;
  }
  return best.rotations;
}

/** pace escala la duración: un poco distinta en cada cuerpo, para que no aterricen a compás. */
export function planTumble(
  from: RestPose,
  to: RestPose,
  style: TumbleStyle,
  random: RandomSource,
  pace = 1,
): Tumble {
  const rotations = chooseRotations(from.orientation, to.orientation, style, random);
  const [slideX, slideY] = flatAxis(random);
  const stops = [
    from,
    { x: to.x + slideX * style.slide, y: to.y + slideY * style.slide },
    { x: to.x + slideX * style.slide * 0.25, y: to.y + slideY * style.slide * 0.25 },
    to,
  ] as const;

  let start = 0;
  const flights = ([0, 1, 2] as const).map((i): Flight => {
    const duration = flightDurations[i] * pace;
    const origin = stops[i];
    const target = stops[(i + 1) as 1 | 2 | 3];
    const flight = {
      ...rotations[i],
      start,
      duration,
      peak: style.peak * (flightDurations[i] / flightDurations[0]) ** 2,
      fromX: origin.x,
      fromY: origin.y,
      toX: target.x,
      toY: target.y,
    };
    start += duration;
    return flight;
  });
  return { from, to, flights };
}

export function restingTumble(pose: RestPose): Tumble {
  return { from: pose, to: pose, flights: [] };
}

export function tumbleDuration({ flights }: Tumble): number {
  const last = flights.at(-1);
  return last ? last.start + last.duration : 0;
}

/** Instante del primer golpe contra la mesa. */
export function firstImpact({ flights }: Tumble): number {
  return flights[0]?.duration ?? 0;
}

export function poseAt({ to, flights }: Tumble, time: number): Pose {
  'worklet';
  for (const flight of flights) {
    const progress = (time - flight.start) / flight.duration;
    if (progress >= 1) continue;
    const u = Math.max(0, progress);
    return {
      x: flight.fromX + (flight.toX - flight.fromX) * u,
      y: flight.fromY + (flight.toY - flight.fromY) * u,
      lift: 4 * flight.peak * u * (1 - u),
      orientation: multiply(fromAxisAngle(flight.axis, flight.angle * u), flight.orientation),
    };
  }
  return { ...to, lift: 0 };
}

export interface Slot {
  readonly x: number;
  readonly y: number;
}

/** Reparte los cuerpos en la rejilla que los deja más grandes, centrada en el origen. */
export function arrangeSlots(
  count: number,
  width: number,
  height: number,
): { cell: number; slots: Slot[] } {
  let columns = 1;
  let cell = 0;
  for (let candidate = 1; candidate <= count; candidate++) {
    const size = Math.min(width / candidate, height / Math.ceil(count / candidate));
    if (size > cell) {
      cell = size;
      columns = candidate;
    }
  }
  const rows = Math.ceil(count / columns);
  const slots = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns);
    const inRow = row === rows - 1 ? count - row * columns : columns;
    return {
      x: ((i % columns) - (inRow - 1) / 2) * cell,
      y: (row - (rows - 1) / 2) * cell,
    };
  });
  return { cell, slots };
}
