import { defaultRandom, type RandomSource } from './random';

/**
 * Convenio de ángulos: radianes, positivos en el sentido de las agujas del reloj.
 * Con giro 0, la porción 0 empieza justo bajo el puntero, que está fijo arriba.
 */
export const fullTurn = 2 * Math.PI;

/**
 * Freno del disco: dω/dt = -(viscosity · ω + friction). El término viscoso manda al
 * principio y el rozamiento seco lo detiene al final, como en una ruleta con lengüeta.
 */
const viscosity = 0.6;
const friction = 1.2;

/** Un gesto más lento (rad/s) no cuenta: bastaría para colocar el disco a mano. */
export const minSpinVelocity = 5;

/** Techo de velocidad (rad/s). Detiene el disco en 4,5 s, dentro del límite de 5 s del producto. */
export const maxSpinVelocity = 28;

/** Vueltas del botón. El intervalo abarca vueltas enteras para no favorecer ninguna porción. */
const buttonTurns = { min: 3.5, range: 2 };

/**
 * Separación mínima entre el puntero parado y una división: 3 grados, o el 15 % de la
 * porción si es estrecha. Un resultado sobre la línea sería correcto pero discutible.
 */
const divisionMargin = { angle: fullTurn / 120, sliceFraction: 0.15 };

/** Error de redondeo admitido al caer sobre una división, en porciones. */
const divisionTolerance = 1e-9;

export interface Spin {
  /** Recorrido total en radianes, con signo. */
  readonly distance: number;
  /** Velocidad inicial en rad/s, sin signo. */
  readonly speed: number;
  /** Segundos hasta pararse. */
  readonly duration: number;
}

/** Porción bajo el puntero sin reducir a una vuelta: cambia en uno por cada división. */
function unwrappedSlice(rotation: number, count: number): number {
  'worklet';
  const position = (-rotation * count) / fullTurn;
  const nearest = Math.round(position);
  return Math.abs(position - nearest) < divisionTolerance ? nearest : Math.floor(position);
}

/** Una división pertenece a la porción que empieza en ella. */
export function sliceAtPointer(rotation: number, count: number): number {
  'worklet';
  return ((unwrappedSlice(rotation, count) % count) + count) % count;
}

/** Divisiones que han pasado bajo el puntero, aunque sean varias en un mismo frame. */
export function divisionsCrossed(from: number, to: number, count: number): number {
  'worklet';
  return Math.abs(unwrappedSlice(to, count) - unwrappedSlice(from, count));
}

/** Giro que deja la primera porción centrada bajo el puntero. */
export function centeredRotation(count: number): number {
  return -fullTurn / count / 2;
}

/**
 * Índice de color de cada porción. Recicla la paleta sin que dos vecinas coincidan,
 * tampoco la última con la primera.
 */
export function sliceColorIndexes(count: number, paletteSize: number): number[] {
  if (paletteSize < 3) throw new RangeError('Hacen falta al menos 3 colores');
  return Array.from({ length: count }, (_, index) => {
    const closesOnFirstColor = index > 0 && index === count - 1 && index % paletteSize === 0;
    return closesOnFirstColor ? Math.floor(paletteSize / 2) : index % paletteSize;
  });
}

/** Camino angular más corto entre dos ángulos, en [-π, π]. */
export function shortestAngle(from: number, to: number): number {
  'worklet';
  const delta = (to - from) % fullTurn;
  if (delta > Math.PI) return delta - fullTurn;
  if (delta < -Math.PI) return delta + fullTurn;
  return delta;
}

/**
 * Velocidad angular de un punto que se mueve alrededor del centro. Cerca del eje, un
 * movimiento mínimo daría velocidades enormes: minRadius acota ese efecto.
 */
export function angularVelocity(
  offsetX: number,
  offsetY: number,
  velocityX: number,
  velocityY: number,
  minRadius: number,
): number {
  'worklet';
  const radiusSquared = Math.max(offsetX * offsetX + offsetY * offsetY, minRadius * minRadius);
  return (offsetX * velocityY - offsetY * velocityX) / radiusSquared;
}

function stopTime(speed: number): number {
  'worklet';
  return Math.log(1 + (viscosity * speed) / friction) / viscosity;
}

/** Solución exacta de la ecuación de freno: no depende de la frecuencia de refresco. */
function distanceAfter(speed: number, time: number): number {
  'worklet';
  const terminal = friction / viscosity;
  return ((speed + terminal) * (1 - Math.exp(-viscosity * time))) / viscosity - terminal * time;
}

/** Inversa del recorrido total, por bisección: el recorrido crece siempre con la velocidad. */
function speedForDistance(distance: number): number {
  'worklet';
  let low = 0;
  let high = 1;
  while (distanceAfter(high, stopTime(high)) < distance) high *= 2;
  // 50 mitades agotan la precisión de un double.
  for (let i = 0; i < 50; i++) {
    const middle = (low + high) / 2;
    if (distanceAfter(middle, stopTime(middle)) < distance) low = middle;
    else high = middle;
  }
  return high;
}

function spinOver(distance: number): Spin {
  'worklet';
  const speed = speedForDistance(Math.abs(distance));
  return { distance, speed, duration: stopTime(speed) };
}

/** Acaba en la misma porción que el giro completo, en menos de una vuelta. */
function withoutFullTurns(spin: Spin): Spin {
  'worklet';
  return spinOver(spin.distance % fullTurn);
}

/**
 * Giro que hereda la velocidad del gesto, o null si es demasiado débil. El techo se
 * alcanza de forma gradual: con un corte seco, todos los gestos fuertes recorrerían lo mismo.
 */
export function flickSpin(velocity: number, reducedMotion: boolean): Spin | null {
  'worklet';
  if (!(Math.abs(velocity) >= minSpinVelocity)) return null;
  const speed = 1 / Math.sqrt(1 / velocity ** 2 + 1 / maxSpinVelocity ** 2);
  const duration = stopTime(speed);
  const distance = Math.sign(velocity) * distanceAfter(speed, duration);
  const spin = { distance, speed, duration };
  return reducedMotion ? withoutFullTurns(spin) : spin;
}

/**
 * Giro del botón. Sortea el recorrido y no la velocidad: la relación entre ambos no es
 * lineal, así que una velocidad uniforme favorecería unas porciones sobre otras.
 */
export function buttonSpin(reducedMotion: boolean, random: RandomSource = defaultRandom): Spin {
  const spin = spinOver((buttonTurns.min + random() * buttonTurns.range) * fullTurn);
  return reducedMotion ? withoutFullTurns(spin) : spin;
}

/**
 * Retoca el recorrido para que el disco no se pare con el puntero sobre una división. La
 * porción ganadora no cambia, y la corrección se reparte por toda la curva.
 */
export function avoidDivisions(spin: Spin, startRotation: number, count: number): Spin {
  'worklet';
  const target = startRotation + spin.distance;
  const width = fullTurn / count;
  const margin = Math.min(divisionMargin.angle, divisionMargin.sliceFraction * width);
  // Recorrido dentro de la porción, medido desde la división en que empieza.
  const offset = -target - unwrappedSlice(target, count) * width;
  const clamped = Math.min(Math.max(offset, margin), width - margin);
  return clamped === offset ? spin : spinOver(spin.distance + offset - clamped);
}

/** Fracción del recorrido (0 a 1) completada en una fracción de la duración. */
export function spinProgress(spin: Spin, timeFraction: number): number {
  'worklet';
  if (spin.distance === 0 || timeFraction >= 1) return 1;
  return distanceAfter(spin.speed, timeFraction * spin.duration) / Math.abs(spin.distance);
}
