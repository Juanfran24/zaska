import { dieFaces } from '@/core/dice';
import { seededRandom } from '@/core/test-utils';

import {
  arrangeSlots,
  bodyAxes,
  coinOrientation,
  dieOrientation,
  firstImpact,
  planTumble,
  poseAt,
  tumbleDuration,
  type Quat,
  type TumbleStyle,
} from './tumble';

const dieStyle: TumbleStyle = {
  peak: 200,
  turns: 1,
  tilts: [2, 0.5],
  axis: 'free',
  slide: 40,
};
const coinStyle: TumbleStyle = { ...dieStyle, turns: 3, tilts: [-0.5, 0.2], axis: 'horizontal' };

/** Cara que queda arriba, a partir de a dónde ha ido cada eje del dado. */
function upperFace(orientation: Quat): number {
  const [x, y, z] = bodyAxes(orientation);
  const heights = new Map([
    [1, z[2]],
    [6, -z[2]],
    [2, y[2]],
    [5, -y[2]],
    [3, x[2]],
    [4, -x[2]],
  ]);
  const [face = 0] = [...heights].reduce((best, entry) => (entry[1] > best[1] ? entry : best));
  return face;
}

/** Ángulo entre dos orientaciones, en radianes. */
function angleBetween(a: Quat, b: Quat): number {
  const dot = a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
  return 2 * Math.acos(Math.min(1, Math.abs(dot)));
}

describe('orientación final', () => {
  it.each(dieFaces)('el dado se para con el %p hacia arriba, plano sobre la mesa', (face) => {
    const random = seededRandom(face);
    for (const previous of dieFaces) {
      const tumble = planTumble(
        { x: 0, y: 0, orientation: dieOrientation(previous, 0.3) },
        { x: 50, y: -20, orientation: dieOrientation(face, -0.2) },
        dieStyle,
        random,
      );
      const end = poseAt(tumble, tumbleDuration(tumble));
      expect(upperFace(end.orientation)).toBe(face);
      expect(end).toMatchObject({ x: 50, y: -20, lift: 0 });
      const uprights = bodyAxes(end.orientation).map((axis) => Math.abs(axis[2]));
      expect(Math.max(...uprights)).toBeCloseTo(1, 6);
    }
  });

  it('la moneda enseña el lado decidido', () => {
    expect(bodyAxes(coinOrientation(true))[2][2]).toBeCloseTo(1);
    expect(bodyAxes(coinOrientation(false))[2][2]).toBeCloseTo(-1);
  });
});

describe('vuelo', () => {
  it.each([
    ['dado', dieStyle, dieOrientation(4, 0.2), dieOrientation(4, -0.2)],
    ['moneda', coinStyle, coinOrientation(true), coinOrientation(false)],
    ['moneda que repite lado', coinStyle, coinOrientation(true), coinOrientation(true)],
  ])('%s: arranca donde estaba y no da saltos', (_name, style, from, to) => {
    const tumble = planTumble(
      { x: -30, y: 10, orientation: from },
      { x: 30, y: 0, orientation: to },
      style,
      seededRandom(4),
    );
    const step = 1 / 240;
    let previous = poseAt(tumble, 0);
    expect(previous).toMatchObject({ x: -30, y: 10, lift: 0 });
    expect(angleBetween(previous.orientation, from)).toBeCloseTo(0, 5);

    for (let time = step; time <= tumbleDuration(tumble) + step; time += step) {
      const pose = poseAt(tumble, time);
      expect(pose.lift).toBeGreaterThanOrEqual(0);
      expect(Math.abs(pose.lift - previous.lift)).toBeLessThan(8);
      expect(Math.hypot(pose.x - previous.x, pose.y - previous.y)).toBeLessThan(3);
      expect(angleBetween(pose.orientation, previous.orientation)).toBeLessThan(0.25);
      previous = pose;
    }
  });

  it('dura menos de 1,2 s y toca la mesa antes de pararse', () => {
    const rest = { x: 0, y: 0, orientation: dieOrientation(1) };
    const tumble = planTumble(rest, rest, dieStyle, seededRandom(1));
    expect(tumbleDuration(tumble)).toBeLessThanOrEqual(1.2);
    expect(firstImpact(tumble)).toBeLessThan(tumbleDuration(tumble));
    expect(poseAt(tumble, firstImpact(tumble)).lift).toBeCloseTo(0);
  });

  it('el dado voltea en vez de girar plano, también si repite cara', () => {
    const random = seededRandom(12);
    for (let i = 0; i < 200; i++) {
      const rest = { x: 0, y: 0, orientation: dieOrientation(6, 0.1) };
      const [flight] = planTumble(rest, rest, dieStyle, random).flights;
      expect(Math.abs(flight?.axis[2] ?? 1)).toBeLessThan(0.7);
      expect(flight?.angle).toBeGreaterThanOrEqual(2 * Math.PI);
    }
  });
});

describe('arrangeSlots', () => {
  it.each([1, 2, 3, 4, 5, 6])('coloca %p dados dentro de la zona y sin solaparse', (count) => {
    const { cell, slots } = arrangeSlots(count, 280, 130);
    expect(slots).toHaveLength(count);
    slots.forEach(({ x, y }, i) => {
      expect(Math.abs(x) + cell / 2).toBeLessThanOrEqual(140.001);
      expect(Math.abs(y) + cell / 2).toBeLessThanOrEqual(65.001);
      for (const other of slots.slice(i + 1)) {
        expect(Math.hypot(x - other.x, y - other.y)).toBeGreaterThanOrEqual(cell - 0.001);
      }
    });
  });
});
