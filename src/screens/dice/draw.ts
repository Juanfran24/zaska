import {
  ClipOp,
  PaintStyle,
  Skia,
  StrokeCap,
  StrokeJoin,
  TileMode,
  type SkCanvas,
  type SkPath,
  type SkPicture,
} from '@shopify/react-native-skia';

import { colors, modeAccents } from '@/theme';

import { bodyAxes, poseAt, type Pose, type Tumble, type Vec3 } from './tumble';

export type BodyShape = 'die' | 'coin';

export interface Scene {
  readonly shape: BodyShape;
  /** Lado del dado o diámetro de la moneda, en dp. */
  readonly size: number;
  readonly width: number;
  readonly height: number;
  /** Punto del lienzo en el que está el centro de la mesa. */
  readonly originX: number;
  readonly originY: number;
  readonly bodies: readonly Tumble[];
}

/** La cámara mira la mesa casi desde arriba: se lee la cara superior y se ve que hay volumen. */
const cameraTilt = (24 * Math.PI) / 180;
const tiltCos = Math.cos(cameraTilt);
const tiltSin = Math.sin(cameraTilt);
/** Distancia de la cámara al centro de la mesa, en dp: cuanto menor, más perspectiva. */
const cameraDistance = 900;

const cornerRatio = 0.16;
const pipRatio = 0.095;
const coinThicknessRatio = 0.1;

function fillPaint(color: string, alpha = 1) {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(color));
  paint.setAlphaf(alpha);
  return paint;
}

function strokePaint(color: string, width: number) {
  const paint = fillPaint(color);
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeWidth(width);
  paint.setStrokeCap(StrokeCap.Round);
  paint.setStrokeJoin(StrokeJoin.Round);
  return paint;
}

/**
 * El halo y las marcas de la moneda se dibujan para un cuerpo de este tamaño, en dp, y la matriz
 * del plano los lleva al real. Así sus pinceles, que son memoria nativa, se crean una vez y no en
 * cada fotograma.
 */
const referenceSize = 100;

const accent = modeAccents.dice;
const edgeFill = fillPaint(colors.border);
const topFill = fillPaint(colors.surfaceRaised);
const sideFill = fillPaint(colors.surface);
const topMark = fillPaint(accent);
const sideMark = fillPaint(accent, 0.55);
const coinRing = strokePaint(accent, referenceSize * 0.035);
const headsStroke = strokePaint(accent, referenceSize * 0.075);
const tailsStroke = strokePaint(accent, referenceSize * 0.12);
/** El único que cambia: solo se usa con algo en el aire, y eso solo pasa en el hilo de UI. */
const glowFill = fillPaint(accent);
/**
 * Un degradado y no un desenfoque: con el tamaño cambiando en cada fotograma, Skia guardaría en la
 * GPU una textura desenfocada por halo y fotograma.
 */
const glowRadius = referenceSize * 1.45;
const glowFalloff = [
  [0, 0.93],
  [0.24, 0.85],
  [0.38, 0.67],
  [0.48, 0.47],
  [0.59, 0.28],
  [0.69, 0.15],
  [0.83, 0.05],
  [1, 0],
] as const;
glowFill.setShader(
  Skia.Shader.MakeRadialGradient(
    { x: 0, y: 0 },
    glowRadius,
    glowFalloff.map(([, alpha]) => {
      const color = Skia.Color(accent);
      color[3] = alpha;
      return color;
    }),
    glowFalloff.map(([stop]) => stop),
    TileMode.Clamp,
  ),
);

/** Puntos de cada cara en una rejilla de -1 a 1. */
const pips: readonly (readonly (readonly [number, number])[])[] = [
  [],
  [[0, 0]],
  [
    [-1, -1],
    [1, 1],
  ],
  [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
];

/** Altura en pantalla y cercanía a la cámara de un punto o dirección de la mesa. */
function viewY(v: Vec3): number {
  'worklet';
  return v[1] * tiltCos - v[2] * tiltSin;
}

function viewDepth(v: Vec3): number {
  'worklet';
  return v[2] * tiltCos + v[1] * tiltSin;
}

function scaled(v: Vec3, factor: number): Vec3 {
  'worklet';
  return [v[0] * factor, v[1] * factor, v[2] * factor];
}

function added(a: Vec3, b: Vec3): Vec3 {
  'worklet';
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function facesCamera(center: Vec3, normal: Vec3): boolean {
  'worklet';
  return (
    -normal[0] * center[0] -
      viewY(normal) * viewY(center) +
      viewDepth(normal) * (cameraDistance - viewDepth(center)) >
    0
  );
}

/**
 * Deja el lienzo listo para dibujar en el plano de una cara: (u, v) son dp sobre ella. La
 * proyección en perspectiva de un plano es una matriz de 3x3, así que Skia dibuja puntos y
 * esquinas ya deformados sin calcular cada vértice.
 */
function enterPlane(canvas: SkCanvas, scene: Scene, center: Vec3, u: Vec3, v: Vec3): void {
  'worklet';
  const { originX, originY } = scene;
  const near = 1 - viewDepth(center) / cameraDistance;
  const nearU = -viewDepth(u) / cameraDistance;
  const nearV = -viewDepth(v) / cameraDistance;
  canvas.save();
  canvas.concat([
    u[0] + originX * nearU,
    v[0] + originX * nearV,
    center[0] + originX * near,
    viewY(u) + originY * nearU,
    viewY(v) + originY * nearV,
    viewY(center) + originY * near,
    nearU,
    nearV,
    near,
  ]);
}

interface ScreenPoint {
  x: number;
  y: number;
}

function cross(o: ScreenPoint, a: ScreenPoint, b: ScreenPoint): number {
  'worklet';
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Contorno convexo (cadena monótona de Andrew). */
function convexHull(points: ScreenPoint[]): ScreenPoint[] {
  'worklet';
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const chain = (ordered: ScreenPoint[]) => {
    const hull: ScreenPoint[] = [];
    for (const point of ordered) {
      while (hull.length >= 2) {
        const last = hull[hull.length - 1] as ScreenPoint;
        const previous = hull[hull.length - 2] as ScreenPoint;
        if (cross(previous, last, point) > 0) break;
        hull.pop();
      }
      hull.push(point);
    }
    hull.pop();
    return hull;
  };
  return [...chain(sorted), ...chain(sorted.reverse())];
}

/** Giro máximo entre dos lados seguidos de un arco, en radianes: a este tamaño se ve curvo. */
const arcStep = 0.17;

/**
 * Envuelve un contorno convexo a una distancia fija, con las esquinas redondas o en punta.
 *
 * Son siempre polígonos, no arcos: Skia no reconoce como convexa una mezcla de rectas y arcos
 * tangentes, así que la dibuja en la CPU y guarda en la GPU una textura por dado y fotograma,
 * hasta llenar cientos de MB. Un polígono convexo se dibuja en la GPU, y recortar con uno de
 * hasta ocho lados tampoco necesita textura.
 */
function offsetOutline(
  hull: readonly ScreenPoint[],
  distance: number,
  corners: 'round' | 'sharp',
): SkPath {
  'worklet';
  const normals = hull.map((point, i) => {
    const next = hull[(i + 1) % hull.length] as ScreenPoint;
    const length = Math.hypot(next.x - point.x, next.y - point.y);
    return { x: (next.y - point.y) / length, y: (point.x - next.x) / length };
  });
  const outline: ScreenPoint[] = [];
  hull.forEach((point, i) => {
    const before = normals[(i + hull.length - 1) % hull.length] as ScreenPoint;
    const after = normals[i] as ScreenPoint;
    const cosine = before.x * after.x + before.y * after.y;
    if (corners === 'sharp') {
      const reach = distance / (1 + cosine);
      outline.push({
        x: point.x + (before.x + after.x) * reach,
        y: point.y + (before.y + after.y) * reach,
      });
      return;
    }
    const start = Math.atan2(before.y, before.x);
    const turn = Math.acos(Math.min(1, Math.max(-1, cosine)));
    const steps = Math.ceil(turn / arcStep);
    for (let step = 0; step <= steps; step++) {
      const angle = start + (steps && (turn * step) / steps);
      outline.push({
        x: point.x + Math.cos(angle) * distance,
        y: point.y + Math.sin(angle) * distance,
      });
    }
  });
  const builder = Skia.PathBuilder.Make();
  outline.forEach(({ x, y }, i) => {
    if (i === 0) builder.moveTo(x, y);
    else builder.lineTo(x, y);
  });
  const path = builder.close().detach();
  builder.dispose();
  return path;
}

function drawDie(canvas: SkCanvas, scene: Scene, center: Vec3, pose: Pose): void {
  'worklet';
  const half = scene.size / 2;
  const radius = scene.size * cornerRatio;
  const [x, y, z] = bodyAxes(pose.orientation);

  // Un cubo de cantos redondos es la envolvente de ocho esferas: se rodea el contorno de sus
  // centros a la distancia del radio.
  const corners: ScreenPoint[] = [];
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      for (const k of [-1, 1]) {
        const inner = half - radius;
        const corner = added(
          added(center, scaled(x, i * inner)),
          added(scaled(y, j * inner), scaled(z, k * inner)),
        );
        const zoom = 1 / (1 - viewDepth(corner) / cameraDistance);
        corners.push({
          x: scene.originX + corner[0] * zoom,
          y: scene.originY + viewY(corner) * zoom,
        });
      }
    }
  }
  const hull = convexHull(corners);
  const outerRadius = radius / (1 - viewDepth(center) / cameraDistance);
  const inset = Math.max(1, scene.size * 0.018);
  // El lienzo se queda con una copia: se liberan ya, sin esperar al recolector de basura.
  const edge = offsetOutline(hull, outerRadius, 'round');
  canvas.drawPath(edge, edgeFill);
  edge.dispose();
  // Las caras vistas de canto sobresaldrían de los cantos redondos. En las esquinas basta con un
  // recorte en punta: las caras ya las tienen redondas.
  const body = offsetOutline(hull, outerRadius - inset, 'sharp');
  canvas.save();
  canvas.clipPath(body, ClipOp.Intersect, true);
  body.dispose();

  // Las caras opuestas suman 7.
  const faces: readonly (readonly [value: number, normal: Vec3, u: Vec3, v: Vec3])[] = [
    [1, z, x, y],
    [6, scaled(z, -1), x, y],
    [2, y, x, z],
    [5, scaled(y, -1), x, z],
    [3, x, y, z],
    [4, scaled(x, -1), y, z],
  ];
  const side = half - inset;
  for (const [value, normal, u, v] of faces) {
    const faceCenter = added(center, scaled(normal, half));
    if (!facesCamera(faceCenter, normal)) continue;
    const isTop = normal[2] > 0.8;
    enterPlane(canvas, scene, faceCenter, u, v);
    canvas.drawRRect(
      {
        rect: { x: -side, y: -side, width: 2 * side, height: 2 * side },
        rx: radius,
        ry: radius,
      },
      isTop ? topFill : sideFill,
    );
    for (const [column, row] of pips[value] ?? []) {
      canvas.drawCircle(
        column * half * 0.48,
        row * half * 0.48,
        scene.size * pipRatio,
        isTop ? topMark : sideMark,
      );
    }
    canvas.restore();
  }
  canvas.restore();
}

/** Cara: un guiño. Cruz: un aspa recta. Se distinguen por la forma, además de por la palabra. */
function drawCoinMark(canvas: SkCanvas, isHeads: boolean): void {
  'worklet';
  const radius = referenceSize / 2;
  canvas.drawCircle(0, 0, radius * 0.84, coinRing);
  if (isHeads) {
    canvas.drawCircle(-radius * 0.3, -radius * 0.2, radius * 0.11, topMark);
    canvas.drawLine(radius * 0.18, -radius * 0.2, radius * 0.42, -radius * 0.2, headsStroke);
    const mouth = radius * 0.44;
    canvas.drawArc(
      { x: -mouth, y: -mouth, width: 2 * mouth, height: 2 * mouth },
      25,
      130,
      false,
      headsStroke,
    );
    return;
  }
  canvas.drawLine(0, -radius * 0.42, 0, radius * 0.42, tailsStroke);
  canvas.drawLine(-radius * 0.42, 0, radius * 0.42, 0, tailsStroke);
}

function drawCoin(canvas: SkCanvas, scene: Scene, center: Vec3, pose: Pose): void {
  'worklet';
  const radius = scene.size / 2;
  const half = (scene.size * coinThicknessRatio) / 2;
  const [x, y, z] = bodyAxes(pose.orientation);
  const isHeads = facesCamera(center, z);
  const normal = scaled(z, isHeads ? 1 : -1);
  // La cruz se dibuja en el reverso, con su propio eje vertical para que no salga del revés.
  const down = scaled(y, isHeads ? 1 : -1);

  // El canto: discos apilados del fondo al frente.
  const layers = 6;
  for (let i = 0; i <= layers; i++) {
    const offset = half * ((2 * i) / layers - 1);
    enterPlane(canvas, scene, added(center, scaled(normal, offset)), x, down);
    canvas.drawCircle(0, 0, radius, edgeFill);
    canvas.restore();
  }
  const zoom = scene.size / referenceSize;
  const face = added(center, scaled(normal, half));
  enterPlane(canvas, scene, face, scaled(x, zoom), scaled(down, zoom));
  canvas.drawCircle(0, 0, (referenceSize / 2) * 0.97, topFill);
  drawCoinMark(canvas, isHeads);
  canvas.restore();
}

/** Altura del centro para que el punto más bajo del cuerpo toque la mesa, sea cual sea su giro. */
function supportHeight(shape: BodyShape, size: number, pose: Pose): number {
  'worklet';
  const [x, y, z] = bodyAxes(pose.orientation);
  if (shape === 'die') return (size / 2) * (Math.abs(x[2]) + Math.abs(y[2]) + Math.abs(z[2]));
  const edge = Math.sqrt(Math.max(0, 1 - z[2] * z[2]));
  return (size / 2) * (edge + coinThicknessRatio * Math.abs(z[2]));
}

/** Halo sobre la mesa: solo lo que está en el aire brilla. */
function drawGlow(canvas: SkCanvas, scene: Scene, pose: Pose): void {
  'worklet';
  const strength = Math.min(1, pose.lift / scene.size);
  if (strength <= 0) return;
  // El lienzo copia el pincel en cada orden, así que cada halo conserva su opacidad.
  glowFill.setAlphaf(0.4 * strength);
  const zoom = scene.size / referenceSize;
  enterPlane(canvas, scene, [pose.x, pose.y, 0], [zoom, 0, 0], [0, zoom, 0]);
  canvas.drawCircle(0, 0, glowRadius, glowFill);
  canvas.restore();
}

export function drawScene(scene: Scene, time: number): SkPicture {
  'worklet';
  const recorder = Skia.PictureRecorder();
  const bounds = { x: 0, y: 0, width: scene.width, height: scene.height };
  const canvas = recorder.beginRecording(bounds);
  const poses = scene.bodies.map((body) => {
    const pose = poseAt(body, time);
    const center: Vec3 = [pose.x, pose.y, pose.lift + supportHeight(scene.shape, scene.size, pose)];
    return { pose, center };
  });
  for (const { pose } of poses) drawGlow(canvas, scene, pose);
  // Del más lejano al más cercano: el de delante tapa.
  poses.sort((a, b) => viewDepth(a.center) - viewDepth(b.center));
  for (const { pose, center } of poses) {
    if (scene.shape === 'die') drawDie(canvas, scene, center, pose);
    else drawCoin(canvas, scene, center, pose);
  }
  const picture = recorder.finishRecordingAsPicture();
  recorder.dispose();
  return picture;
}
