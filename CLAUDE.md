# Zaska

App móvil de selección aleatoria para grupos: Dedos (multitouch), Ruleta, Pajitas y Dados con moneda. Sin registro, sin backend, en español y solo en modo oscuro. Eslogan: "Toca y que decida el azar."

Lee antes de cambiar algo que se vea o se sienta:

- [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md): qué debe pasar en cada modo y qué queda fuera.
- [DESIGN_PRINCIPLES.md](DESIGN_PRINCIPLES.md): color, tipografía, movimiento, hápticos, sonido y accesibilidad.
- [AGENTS.md](AGENTS.md): cómo consultar la documentación de esta versión de Expo. Lo gestiona la CLI de Expo; no lo edites a mano.

## Stack

Expo SDK 58, React Native 0.88, React 19.3 con React Compiler, TypeScript 6 estricto, Expo Router, Reanimated 4.7 con Worklets, Gesture Handler 3 (API de hooks), Skia 2, MMKV 4, expo-haptics y expo-audio.

Usa módulos nativos que Expo Go no incluye: hace falta compilar la app. No instales `expo-dev-client`: su menú se abre con tres dedos y rompe el modo Dedos.

## Comandos

```sh
npm run android     # compila, instala y abre el build de depuración, con Metro
npm start           # Metro para un build ya instalado
npm run verify      # tipos, lint y pruebas
npm run format      # Prettier
```

`android/` e `ios/` se generan y no se versionan. La configuración nativa va en `app.json`.

## Estructura

```
src/
  app/          rutas de Expo Router; cada archivo solo renderiza su pantalla
  screens/      una carpeta por pantalla, con sus componentes privados al lado
  components/   piezas compartidas: Screen, Button, SegmentedControl, Text, DeadEnd
  core/         lógica pura: azar, reparto, ángulos, turnos
  services/     efectos: almacenamiento, ajustes, hápticos y sonido
  theme/        única fuente de color, espacio, tipografía y movimiento
  modes.ts      nombre, acento y ruta de cada modo
```

Las dependencias van en un sentido: `app` → `screens` → `components` → `services` → `core`. `theme` puede usarse desde cualquier capa menos `core`.

## Fronteras de módulos

Cada módulo es dueño de sus archivos. Quien trabaja en uno usa los demás por su interfaz pública; si necesita que cambie, el cambio se hace en el módulo dueño.

| Módulo              | Archivos                                                                                      | Expone                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Dedos               | `screens/touch`, `core/selection`                                                             | `TouchScreen`                                                                             |
| Ruleta              | `screens/wheel`, `core/wheel`, `services/wheel-lists`, `app/wheel-lists/` (selector y editor) | `WheelScreen`, `WheelListsScreen`, `WheelListEditorScreen`, `wheelLists`, `useWheelLists` |
| Persistencia        | `services/storage`, `services/settings`, `services/__mocks__` (MMKV en Jest)                  | `storage`, `storageKeys`, `getSetting`, `setSetting`, `useSetting`                        |
| Pajitas             | `screens/straws`, `core/straws`                                                               | `StrawsScreen`                                                                            |
| Dados y moneda      | `screens/dice`, `core/dice`                                                                   | `DiceScreen`                                                                              |
| Feedback            | `services/feedback`, `assets/sounds`, `scripts/` de generación                                | `playFeedback`, `preloadFeedback`, `FeedbackEvent`                                        |
| Navegación e inicio | `app/`, `screens/home`, `modes.ts`, iconos de `assets/`                                       | rutas, `modes`                                                                            |
| Base común          | `theme/`, `components/`, `core/random`                                                        | tokens, componentes, `RandomSource`                                                       |

ESLint impide que una pantalla importe a otra, que `core` importe nada fuera de `core` y que se use `Math.random` fuera de `core/random.ts`.

## Reglas de código

- Archivos en kebab-case y exports con nombre. `export default` solo en `src/app`. Alias `@/*` para `src/*` y `@/assets/*` para `assets/*`.
- Sin `any` ni `@ts-ignore`. Con `noUncheckedIndexedAccess`, un `as` tras indexar solo vale si el índice está demostrado en esa misma función.
- El azar entra como parámetro `RandomSource`, con `defaultRandom` por defecto. `Math.random` solo aparece en `core/random.ts`. En pruebas usa `seededRandom` o `sequenceRandom` de `core/test-utils`.
- El resultado se decide en `core` y la animación lo representa. Una animación nunca decide quién gana. Única excepción: la ruleta, donde el ángulo final es el resultado y `core/wheel` lo traduce a porción.
- Colores, tamaños y duraciones salen de `@/theme`. Un valor suelto necesita un comentario que diga por qué.
- Las pantallas emiten eventos con `playFeedback`; nunca llaman a expo-haptics ni a expo-audio.
- Comentarios solo para lo que el código no puede decir.

## Hilo de UI

- Lo que cambia en cada frame vive en shared values y se dibuja desde worklets. Nada de `setState` dentro de un gesto o una animación.
- Los shared values se leen y escriben con `.get()` y `.set()`, nunca con `.value` ni durante el render: es la forma compatible con React Compiler.
- Para volver a JavaScript usa `scheduleOnRN(fn, ...args)` de `react-native-worklets`, solo en transiciones (empieza, cruza un umbral, termina), nunca por frame.
- Anima `transform` y `opacity`, o dibuja en Skia. No animes propiedades de layout.
- En un dibujo por fotograma, crea pinceles y filtros una vez, fuera del worklet, y libera con `dispose()` los trazados temporales: son memoria nativa.
- Gestos con los hooks de Gesture Handler 3 (`usePanGesture`, `useManualGesture`...) y `GestureDetector`.
- Cancela al desmontar temporizadores, animaciones en bucle y suscripciones.
- `Button` y `SegmentedControl` usan el `Pressable` de React Native. Colócalos como hermanos del `GestureDetector`, no dentro.

## Pruebas

Junto al archivo que prueban (`random.test.ts`). Cubren `core`, `services` y la lógica de pantalla que no depende de React (`round`, `tumble`, `board-layout`...); el comportamiento visual se comprueba en un dispositivo. El índice `@/theme` arrastra Reanimated, que no arranca en Node: en código que se prueba, importa `@/theme/colors` o simula Reanimated como `round.test.ts`. La probabilidad se prueba con azar sembrado y chi cuadrado, no con márgenes a ojo.

## Terminado significa

1. `npm run verify` pasa sin avisos.
2. La lógica nueva de `core` y `services` tiene pruebas, incluidos los extremos.
3. El flujo se ha usado en un dispositivo o emulador, sin errores en los logs, y se ha mirado una captura.
4. Se ha salido del modo a mitad de una animación y vuelto a entrar sin restos.
5. Funciona con reducir movimiento activado, con texto grande y con el sonido apagado.
6. Se dice qué plataforma se probó. Android no valida iOS.
