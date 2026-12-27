/**
 * Genera los iconos y el splash de Zaska sin dependencias: node scripts/generate-icons.mjs
 *
 * La marca es el zas: un bloque de color plano, torcido, partido en dos por una Z que lo cruza de lado
 * a lado. La Z es hueco: se ve el fondo, así que la misma forma sirve teñida de un solo color.
 * Tras cambiarla hay que regenerar android/ e ios/ para que los iconos nativos la recojan.
 */
import { Buffer } from 'node:buffer';
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

// Copia de src/theme/colors.ts (background y modeAccents.touch): Node no importa ese TypeScript.
const ink = [0x07, 0x07, 0x0c];
const block = [0xc6, 0xff, 0x3d];

// Coordenadas de la marca con el centro en el origen y el bloque de lado 1.
const blockHalf = 0.5;
const blockRadius = 0.09;
const tilt = (-8 * Math.PI) / 180;
// Los extremos se salen del bloque para que el corte sea limpio.
const letter = [
  [-0.7, -0.31],
  [0.32, -0.31],
  [0.32, -0.13],
  [-0.03, 0.12],
  [0.7, 0.12],
  [0.7, 0.31],
  [-0.32, 0.31],
  [-0.32, 0.13],
  [0.03, -0.12],
  [-0.7, -0.12],
];

/** Distancia con signo a un cuadrado redondeado: negativa dentro. */
function blockDistance(x, y) {
  const qx = Math.abs(x) - blockHalf + blockRadius;
  const qy = Math.abs(y) - blockHalf + blockRadius;
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  return outside + Math.min(Math.max(qx, qy), 0) - blockRadius;
}

/** Distancia con signo a un polígono: negativa dentro. */
function polygonDistance(points, x, y) {
  let nearest = Infinity;
  let inside = false;
  points.forEach(([ax, ay], index) => {
    const [bx, by] = points[(index + 1) % points.length];
    const ex = bx - ax;
    const ey = by - ay;
    const along = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey);
    const t = Math.min(Math.max(along, 0), 1);
    nearest = Math.min(nearest, Math.hypot(x - ax - ex * t, y - ay - ey * t));
    if (ay > y !== by > y && x < ax + ((y - ay) * ex) / ey) inside = !inside;
  });
  return inside ? -nearest : nearest;
}

/** Dibuja la marca centrada. `side` es el lado del bloque respecto al lienzo. */
function drawMark({ size, side, background, color = block }) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size * side;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);

  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const dx = (column + 0.5 - size / 2) / scale;
      const dy = (row + 0.5 - size / 2) / scale;
      const x = dx * cos + dy * sin;
      const y = dy * cos - dx * sin;
      const distance = Math.max(blockDistance(x, y), -polygonDistance(letter, x, y));
      // La distancia en píxeles al borde da el antialiasing: medio píxel a cada lado.
      const alpha = Math.min(Math.max(0.5 - distance * scale, 0), 1);

      const offset = (row * size + column) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        const base = background ? background[channel] : color[channel];
        pixels[offset + channel] = Math.round(base + (color[channel] - base) * alpha);
      }
      pixels[offset + 3] = background ? 255 : Math.round(alpha * 255);
    }
  }
  return pixels;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** PNG de 8 bits por canal. Sin canal alfa si es opaco: la App Store rechaza iconos con él. */
function encodePng(pixels, size, opaque) {
  const channels = opaque ? 3 : 4;
  const stride = size * channels + 1;
  const raw = Buffer.alloc(stride * size);
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const from = (row * size + column) * 4;
      pixels.copy(raw, row * stride + 1 + column * channels, from, from + channels);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = opaque ? 2 : 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// El bloque cabe en un círculo de 1,34 veces su lado. Android puede recortar el icono adaptable a un
// círculo del 66 % del lienzo, y el splash a uno de 192 dp sobre los 200 que ocupa la imagen.
const icons = [
  { file: 'icon.png', size: 1024, side: 0.62, background: ink },
  { file: 'android-icon-foreground.png', size: 1024, side: 0.44 },
  { file: 'android-icon-monochrome.png', size: 1024, side: 0.44, color: [255, 255, 255] },
  { file: 'splash-icon.png', size: 1024, side: 0.64 },
];

for (const { file, ...options } of icons) {
  const png = encodePng(drawMark(options), options.size, Boolean(options.background));
  writeFileSync(new URL(`../assets/${file}`, import.meta.url), png);
  console.log(`assets/${file}: ${options.size} px, ${png.length} bytes`);
}
