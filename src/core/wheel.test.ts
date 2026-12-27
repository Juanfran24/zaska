import { seededRandom } from '@/core/test-utils';
import {
  angularVelocity,
  avoidDivisions,
  buttonSpin,
  centeredRotation,
  divisionsCrossed,
  flickSpin,
  fullTurn,
  maxSpinVelocity,
  minSpinVelocity,
  shortestAngle,
  sliceAtPointer,
  sliceColorIndexes,
  spinProgress,
  type Spin,
} from '@/core/wheel';

const everyCount = Array.from({ length: 23 }, (_, index) => index + 2);
const almostOne = 1 - Number.EPSILON;

/** Percentil 99,9 de chi cuadrado (Wilson-Hilferty). */
function chiSquareLimit(degrees: number): number {
  const term = 2 / (9 * degrees);
  return degrees * (1 - term + 3.0902 * Math.sqrt(term)) ** 3;
}

function chiSquare(counts: readonly number[]): number {
  const expected = counts.reduce((sum, count) => sum + count, 0) / counts.length;
  return counts.reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
}

describe('sliceAtPointer', () => {
  it('una división pertenece a la porción que empieza en ella, en cualquier vuelta', () => {
    for (const count of everyCount) {
      const slice = fullTurn / count;
      for (const turns of [-50, -1, 0, 1, 50]) {
        for (let index = 0; index < count; index++) {
          const division = turns * fullTurn - index * slice;
          expect(sliceAtPointer(division, count)).toBe(index);
          expect(sliceAtPointer(division - 1e-6, count)).toBe(index);
          expect(sliceAtPointer(division + 1e-6, count)).toBe((index - 1 + count) % count);
        }
      }
    }
  });

  it('girar en el sentido del reloj trae la última porción', () => {
    expect(sliceAtPointer(0.1, 4)).toBe(3);
    expect(sliceAtPointer(-0.1, 4)).toBe(0);
  });

  it('el giro centrado apunta a la primera porción', () => {
    for (const count of everyCount) {
      expect(sliceAtPointer(centeredRotation(count), count)).toBe(0);
    }
  });
});

describe('divisionsCrossed', () => {
  const slice = fullTurn / 8;

  it('no cuenta el movimiento dentro de una porción', () => {
    expect(divisionsCrossed(-0.1 * slice, -0.9 * slice, 8)).toBe(0);
    expect(divisionsCrossed(1, 1, 8)).toBe(0);
  });

  it('cuenta varias divisiones de golpe en ambos sentidos', () => {
    expect(divisionsCrossed(0.5 * slice, 3.5 * slice, 8)).toBe(3);
    expect(divisionsCrossed(3.5 * slice, 0.5 * slice, 8)).toBe(3);
    expect(divisionsCrossed(-0.5 * slice, 0.5 * slice, 8)).toBe(1);
    expect(divisionsCrossed(0.5 * slice, 0.5 * slice - 2 * fullTurn, 8)).toBe(16);
  });

  it('partir en frames no pierde ni duplica cruces, tampoco parando sobre una división', () => {
    for (const direction of [1, -1]) {
      let total = 0;
      for (let frame = 0; frame < 160; frame++) {
        const from = (direction * frame * slice) / 4;
        total += divisionsCrossed(from, (direction * (frame + 1) * slice) / 4, 8);
      }
      expect(total).toBe(40);
    }
  });
});

describe('sliceColorIndexes', () => {
  it('ninguna porción comparte color con sus vecinas', () => {
    for (const count of everyCount) {
      const indexes = sliceColorIndexes(count, 12);
      expect(indexes).toHaveLength(count);
      indexes.forEach((color, index) => {
        expect(color).toBeLessThan(12);
        expect(color).not.toBe(indexes[(index + 1) % count]);
      });
    }
  });

  it('admite una sola porción', () => {
    expect(sliceColorIndexes(1, 12)).toEqual([0]);
  });
});

describe('ángulos del gesto', () => {
  it('toma el camino corto al pasar de π a -π', () => {
    expect(shortestAngle(3, -3)).toBeCloseTo(fullTurn - 6);
    expect(shortestAngle(-3, 3)).toBeCloseTo(6 - fullTurn);
    expect(shortestAngle(1, 1.5)).toBeCloseTo(0.5);
  });

  it('es positiva en el sentido del reloj, con la Y de pantalla hacia abajo', () => {
    // Dedo a la derecha del centro, bajando.
    expect(angularVelocity(100, 0, 0, 500, 30)).toBeCloseTo(5);
    // Dedo arriba, hacia la izquierda.
    expect(angularVelocity(0, -100, -500, 0, 30)).toBeCloseTo(-5);
  });

  it('ignora el movimiento radial y no se dispara junto al eje', () => {
    expect(angularVelocity(100, 0, 900, 0, 30)).toBeCloseTo(0);
    expect(angularVelocity(0, 0, 900, 900, 30)).toBe(0);
    expect(angularVelocity(1, 0, 0, 900, 30)).toBeCloseTo(1);
  });
});

describe('flickSpin', () => {
  it('descarta el gesto débil y acepta el límite exacto', () => {
    for (const velocity of [0, 4.99, -4.99, NaN]) expect(flickSpin(velocity, false)).toBeNull();
    expect(flickSpin(minSpinVelocity, false)).not.toBeNull();
    expect(flickSpin(-minSpinVelocity, false)).not.toBeNull();
  });

  it('gira hacia donde va el dedo, con recorridos simétricos', () => {
    const right = flickSpin(12, false) as Spin;
    const left = flickSpin(-12, false) as Spin;
    expect(right.distance).toBeGreaterThan(0);
    expect(left.distance).toBeCloseTo(-right.distance);
    expect(left.duration).toBeCloseTo(right.duration);
  });

  it('más velocidad recorre siempre más, sin pasar de 5 segundos', () => {
    let previous = 0;
    for (let velocity = minSpinVelocity; velocity < 200; velocity += 0.5) {
      const spin = flickSpin(velocity, false) as Spin;
      expect(spin.distance).toBeGreaterThan(previous);
      expect(spin.speed).toBeLessThan(maxSpinVelocity);
      expect(spin.duration).toBeLessThan(5);
      previous = spin.distance;
    }
  });

  it('conserva la velocidad de un gesto normal', () => {
    expect((flickSpin(8, false) as Spin).speed).toBeGreaterThan(7.5);
  });

  it('con movimiento reducido da menos de una vuelta y acaba en la misma porción', () => {
    for (const velocity of [5, 9, 17, 40, -6, -25]) {
      const full = flickSpin(velocity, false) as Spin;
      const reduced = flickSpin(velocity, true) as Spin;
      expect(Math.abs(reduced.distance)).toBeLessThan(fullTurn);
      expect(Math.sign(reduced.distance)).toBe(Math.sign(full.distance));
      expect(sliceAtPointer(reduced.distance, 24)).toBe(sliceAtPointer(full.distance, 24));
    }
  });
});

describe('avoidDivisions', () => {
  const degree = fullTurn / 360;

  it('se aleja de las divisiones sin cambiar de porción, de 2 a 24 opciones y en ambos sentidos', () => {
    for (const count of everyCount) {
      const width = fullTurn / count;
      const margin = Math.min(3 * degree, 0.15 * width);
      const start = 0.37 * width;
      for (const turns of [4, -4]) {
        for (let index = 0; index < count; index++) {
          for (const nudge of [-0.01, -1e-6, 0, 1e-6, 0.01, 0.5]) {
            const distance = turns * fullTurn - start - (index + nudge) * width;
            const spin = avoidDivisions({ distance, speed: 0, duration: 0 }, start, count);
            const target = start + spin.distance;

            expect(sliceAtPointer(target, count)).toBe(sliceAtPointer(start + distance, count));
            expect(sliceAtPointer(target + 0.999 * margin, count)).toBe(
              sliceAtPointer(target - 0.999 * margin, count),
            );
            expect(Math.abs(spin.distance - distance)).toBeLessThan(1.001 * margin);
            expect(Math.sign(spin.distance)).toBe(Math.sign(turns));
          }
        }
      }
    }
  });

  it('no toca un giro que ya acaba lejos de las divisiones', () => {
    const spin: Spin = { distance: 20.5 * (fullTurn / 8), speed: 15, duration: 3 };
    expect(avoidDivisions(spin, 0, 8)).toBe(spin);
  });

  it('la curva corregida recorre exactamente la nueva distancia, casi a la misma velocidad', () => {
    for (const velocity of [5, 12, -30]) {
      const spin = flickSpin(velocity, false) as Spin;
      // Coloca el inicio para que el final caiga justo sobre una división.
      const adjusted = avoidDivisions(spin, -spin.distance, 8);
      expect(adjusted.distance).not.toBe(spin.distance);
      expect(spinProgress(adjusted, 1 - 1e-12)).toBeCloseTo(1, 6);
      expect(Math.abs(adjusted.speed - spin.speed)).toBeLessThan(0.1);
      expect(adjusted.duration).toBeLessThan(5);
    }
  });
});

describe('spinProgress', () => {
  const spin = flickSpin(20, false) as Spin;

  it('va de 0 a 1 y siempre avanza, cada vez más despacio', () => {
    expect(spinProgress(spin, 0)).toBe(0);
    expect(spinProgress(spin, 1)).toBe(1);
    expect(spinProgress(spin, 1 - 1e-9)).toBeCloseTo(1);
    let previousStep = Infinity;
    for (let i = 1; i <= 100; i++) {
      const step = spinProgress(spin, i / 100) - spinProgress(spin, (i - 1) / 100);
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(previousStep);
      previousStep = step;
    }
  });

  it('arranca a la velocidad del gesto y cumple la ecuación de freno', () => {
    // Integración numérica independiente de la solución cerrada.
    const dt = 1e-4;
    let speed = spin.speed;
    let distance = 0;
    let time = 0;
    while (speed > 0) {
      distance += speed * dt;
      speed -= (0.6 * speed + 1.2) * dt;
      time += dt;
    }
    expect(time).toBeCloseTo(spin.duration, 2);
    expect(distance / spin.distance).toBeCloseTo(1, 3);
    const firstInstant = 1e-5;
    const initialSpeed =
      (spinProgress(spin, firstInstant) * spin.distance) / (firstInstant * spin.duration);
    expect(initialSpeed).toBeCloseTo(spin.speed, 1);
  });

  it('un recorrido nulo está terminado', () => {
    expect(spinProgress({ distance: 0, speed: 0, duration: 0 }, 0)).toBe(1);
  });
});

describe('buttonSpin', () => {
  it('da varias vueltas y para antes de 5 segundos en ambos extremos del azar', () => {
    for (const value of [0, almostOne]) {
      const spin = buttonSpin(false, () => value);
      expect(spin.distance).toBeGreaterThan(3 * fullTurn);
      expect(spin.duration).toBeLessThan(5);
      // La velocidad calculada recorre de verdad la distancia sorteada.
      expect(spinProgress(spin, 1 - 1e-12)).toBeCloseTo(1, 6);
    }
  });

  it('con movimiento reducido da menos de una vuelta', () => {
    const random = seededRandom(3);
    for (let i = 0; i < 200; i++) {
      const spin = buttonSpin(true, random);
      expect(spin.distance).toBeGreaterThanOrEqual(0);
      expect(spin.distance).toBeLessThan(fullTurn);
    }
  });

  it.each([
    ['completo', false],
    ['reducido', true],
  ])('reparte por igual entre porciones desde cualquier posición (giro %s)', (_name, reduced) => {
    const random = seededRandom(11);
    for (const count of [2, 3, 7, 13, 24]) {
      const start = centeredRotation(count) + count;
      const counts = new Array<number>(count).fill(0);
      for (let i = 0; i < 12_000; i++) {
        const slice = sliceAtPointer(start + buttonSpin(reduced, random).distance, count);
        counts[slice] = (counts[slice] ?? 0) + 1;
      }
      expect(chiSquare(counts)).toBeLessThan(chiSquareLimit(count - 1));
    }
  });

  it('ni los giros lentos ni los rápidos favorecen una porción', () => {
    const count = 10;
    const samples = 2_000;
    for (const [from, to] of [
      [0, 0.5],
      [0.5, 1],
      [0.25, 0.75],
    ] as const) {
      const counts = new Array<number>(count).fill(0);
      for (let i = 0; i < samples; i++) {
        const value = from + ((i + 0.5) / samples) * (to - from);
        const slice = sliceAtPointer(buttonSpin(false, () => value).distance, count);
        counts[slice] = (counts[slice] ?? 0) + 1;
      }
      for (const total of counts) expect(Math.abs(total - samples / count)).toBeLessThanOrEqual(1);
    }
  });
});
