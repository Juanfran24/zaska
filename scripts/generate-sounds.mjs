/**
 * Sintetiza los sonidos de la app en assets/sounds. Sin dependencias ni muestras
 * de terceros, y con ruido sembrado: el mismo script produce siempre los mismos bytes.
 *
 *   node scripts/generate-sounds.mjs
 */
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 22050;
/** Rampas que evitan el clic de arrancar o cortar la onda fuera de cero. */
const ATTACK = 0.002;
const RELEASE = 0.012;

const outputDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');

function createNoise(seed) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 31 - 1;
  };
}

/** Oscilador que acumula fase, para que un barrido de tono no salte. */
function createOscillator(shape = Math.sin) {
  let phase = 0;
  return (frequency) => {
    phase += (2 * Math.PI * frequency) / SAMPLE_RATE;
    return shape(phase);
  };
}

/** Paso banda de estado variable: da cuerpo al ruido. Estable por debajo de unos 3,5 kHz. */
function createBandpass(q) {
  let low = 0;
  let band = 0;
  return (input, frequency) => {
    const f = 2 * Math.sin((Math.PI * frequency) / SAMPLE_RATE);
    low += f * band;
    band += f * (input - low - band / q);
    return band / q;
  };
}

const decay = (t, halfLife) => (t < 0 ? 0 : 2 ** (-t / halfLife));
const glide = (t, from, to, halfLife) => to + (from - to) * decay(t, halfLife);
/** Añade armónicos: el altavoz de un móvil apenas reproduce por debajo de 200 Hz. */
const saturate = (x, drive) => Math.tanh(x * drive) / Math.tanh(drive);

const sounds = {
  // Nota breve: un dedo se une.
  join: {
    duration: 0.16,
    peak: 0.42,
    create() {
      const [base, octave] = [createOscillator(), createOscillator()];
      return (t) => {
        const pitch = glide(t, 520, 660, 0.012);
        return (base(pitch) + 0.3 * octave(pitch * 2)) * decay(t, 0.035);
      };
    },
  },
  // Clic seco: puede sonar 25 veces por segundo, así que es el más corto y discreto.
  tick: {
    duration: 0.03,
    peak: 0.36,
    create() {
      const noise = createNoise(11);
      const filter = createBandpass(2);
      const body = createOscillator();
      return (t) =>
        2 * filter(noise(), 3200) * decay(t, 0.002) + 0.7 * body(1500) * decay(t, 0.0035);
    },
  },
  // Pulso de la cuenta atrás.
  countdown: {
    duration: 0.12,
    peak: 0.45,
    create() {
      const [base, fifth] = [createOscillator(), createOscillator()];
      return (t) => (base(392) + 0.35 * fifth(784)) * decay(t, 0.022);
    },
  },
  // Agitar: golpes secos cada vez más juntos.
  roll: {
    duration: 0.46,
    peak: 0.52,
    create() {
      const noise = createNoise(23);
      const filter = createBandpass(3.5);
      const hits = [0, 0.085, 0.16, 0.225, 0.285, 0.335, 0.38];
      return (t) => {
        let envelope = 0;
        let pitch = 1400;
        hits.forEach((start, i) => {
          if (t < start) return;
          envelope = decay(t - start, 0.011) * (0.65 + 0.05 * i);
          pitch = i % 2 === 0 ? 1400 : 1900;
        });
        return filter(noise(), pitch) * envelope;
      };
    },
  },
  // Golpe contra la mesa.
  land: {
    duration: 0.2,
    peak: 0.62,
    create() {
      const noise = createNoise(37);
      const filter = createBandpass(1.5);
      const body = createOscillator();
      return (t) =>
        saturate(body(glide(t, 340, 150, 0.014)) * decay(t, 0.03), 2.2) +
        1.2 * filter(noise(), 1700) * decay(t, 0.006);
    },
  },
  // Acorde corto y neutro: re, la, re.
  reveal: {
    duration: 0.42,
    peak: 0.46,
    create() {
      const notes = [293.66, 440, 587.33].map((frequency, i) => ({
        frequency,
        start: i * 0.022,
        tone: createOscillator(),
        overtone: createOscillator(),
      }));
      return (t) =>
        notes.reduce(
          (sum, { frequency, start, tone, overtone }) =>
            sum +
            (tone(frequency) + 0.25 * overtone(frequency * 2)) *
              decay(t - start, 0.075) *
              Math.min(1, Math.max(0, t - start) / 0.004),
          0,
        );
    },
  },
  // El zas: latigazo de ruido que cae y acorde mayor abierto encima.
  win: {
    duration: 0.85,
    peak: 0.72,
    create() {
      const noise = createNoise(53);
      const filter = createBandpass(1.2);
      const kick = createOscillator();
      const notes = [392, 587.33, 783.99, 987.77].map((frequency) => [
        frequency,
        createOscillator(),
        createOscillator(),
      ]);
      return (t) => {
        const whip = 1.5 * filter(noise(), glide(t, 3400, 900, 0.03)) * decay(t, 0.028);
        const hit = 0.9 * kick(glide(t, 420, 160, 0.015)) * decay(t, 0.03);
        const swell = Math.min(1, Math.max(0, t - 0.03) / 0.008);
        const chord = notes.reduce(
          (sum, [frequency, tone, overtone]) =>
            sum + tone(frequency) + 0.35 * overtone(frequency * 2.003),
          0,
        );
        return whip + hit + 0.6 * chord * swell * decay(t - 0.03, 0.15);
      };
    },
  },
  // Golpe grave que se hunde, con un semitono de roce.
  lose: {
    duration: 0.6,
    peak: 0.5,
    create() {
      const noise = createNoise(71);
      const filter = createBandpass(1.5);
      const [low, rub] = [createOscillator(), createOscillator()];
      return (t) => {
        const pitch = glide(t, 330, 116, 0.07);
        const body = (low(pitch) + 0.7 * rub(pitch * 1.06)) * decay(t, 0.11);
        return saturate(body, 2.8) + 0.9 * filter(noise(), 900) * decay(t, 0.012);
      };
    },
  },
};

function render({ duration, peak, create }) {
  const length = Math.round(duration * SAMPLE_RATE);
  const voice = create();
  const samples = Float64Array.from({ length }, (_, i) => {
    const t = i / SAMPLE_RATE;
    const remaining = (length - 1 - i) / SAMPLE_RATE;
    return voice(t) * Math.min(1, t / ATTACK) * Math.min(1, remaining / RELEASE);
  });
  const loudest = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  return samples.map((value) => (value / loudest) * peak);
}

/** WAV PCM de 16 bits, mono. */
function encodeWav(samples) {
  const dataSize = samples.length * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataSize, 40);
  samples.forEach((value, i) => wav.writeInt16LE(Math.round(value * 32767), 44 + i * 2));
  return wav;
}

mkdirSync(outputDir, { recursive: true });
for (const [name, sound] of Object.entries(sounds)) {
  const samples = render(sound);
  const wav = encodeWav(samples);
  writeFileSync(join(outputDir, `${name}.wav`), wav);

  // Los primeros 100 ms son los que el oído compara entre sonidos cortos.
  const onset = samples.subarray(0, SAMPLE_RATE / 10);
  const loudness = Math.sqrt(onset.reduce((sum, value) => sum + value * value, 0) / onset.length);
  console.log(
    `${name.padEnd(10)} ${Math.round(sound.duration * 1000)} ms  ${(wav.length / 1024).toFixed(1)} KB  ` +
      `pico ${sound.peak.toFixed(2)}  RMS ${loudness.toFixed(3)}`,
  );
}
