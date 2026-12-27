# Zaska

App móvil para que un grupo decida algo al azar: quién empieza, qué equipos se forman, qué se cena o a quién le toca el reto. Eslogan: "Toca y que decida el azar."

- Cuatro modos sin registro, sin backend y sin permisos que pedir al usuario.
- React Native con Expo SDK 58, TypeScript estricto y React Compiler.
- Los gestos, las animaciones y el dibujo corren en el hilo de UI con Reanimated, Gesture Handler y Skia.
- El azar vive en funciones puras, separado de la animación, y se prueba con chi cuadrado.

| Inicio                               | Dedos                                | Equipos                                          |
| ------------------------------------ | ------------------------------------ | ------------------------------------------------ |
| ![Inicio](docs/screenshots/home.png) | ![Dedos](docs/screenshots/touch.png) | ![Dedos por equipos](docs/screenshots/teams.png) |

| Ruleta                                | Pajitas                                 | Dados                               |
| ------------------------------------- | --------------------------------------- | ----------------------------------- |
| ![Ruleta](docs/screenshots/wheel.png) | ![Pajitas](docs/screenshots/straws.png) | ![Dados](docs/screenshots/dice.png) |

## Los modos

- **Dedos.** Cada persona apoya un dedo, hasta diez. Tras un segundo sin entradas ni salidas empieza una cuenta atrás de 1,5 segundos. Elige un ganador, reparte en 2, 3 o 4 equipos u ordena los turnos.
- **Ruleta.** Se lanza con el dedo o con un botón y vibra al pasar cada división. Trae tres listas y permite crear, editar y duplicar listas propias, guardadas en MMKV. La opción elegida se puede quitar antes de seguir.
- **Pajitas.** Para grupos que no caben en la pantalla: de 2 a 30 participantes y uno o varios castigados. Cada persona saca una pajita, tirando de ella o tocándola.
- **Dados y moneda.** De uno a seis dados con su suma, o una moneda.

## Arquitectura

```mermaid
flowchart TD
  app["app/<br/>rutas de Expo Router"]
  screens["screens/<br/>una carpeta por pantalla"]
  components["components/<br/>piezas compartidas"]
  services["services/<br/>MMKV, ajustes, hápticos, sonido"]
  core["core/<br/>azar, reparto, ángulos, turnos"]

  app --> screens
  app --> components
  app --> services
  screens --> components
  screens --> services
  screens --> core
  components --> services
```

`core` es TypeScript puro y no importa nada de fuera de su carpeta. Las pantallas no se importan entre sí. ESLint comprueba las dos reglas ([eslint.config.js](eslint.config.js)). Los colores, tamaños y duraciones salen de `theme/`, que usan todas las capas menos `core`.

En Dedos, Pajitas y Dados, `core` decide el resultado y la animación lo representa. En la ruleta el resultado es el ángulo en el que se detiene el disco, y `core/wheel` lo traduce a una porción.

Las pantallas no llaman a los módulos de vibración ni de audio. Emiten un evento, como `playFeedback('win')`, y [services/feedback.ts](src/services/feedback.ts) decide cómo suena y vibra en cada plataforma según los ajustes.

## Qué corre en el hilo de UI

### Dedos: una máquina de estados en worklets

```mermaid
stateDiagram-v2
  [*] --> waiting
  waiting --> settling: hay dedos suficientes
  settling --> countdown: 1 s sin cambios
  settling --> settling: alguien entra o sale
  settling --> waiting: faltan dedos
  countdown --> settling: alguien entra o sale
  countdown --> waiting: faltan dedos
  countdown --> result: 1,5 s
  result --> waiting: ronda nueva sin dedos suficientes
  result --> settling: ronda nueva con dedos suficientes
```

El motor está en [round.ts](src/screens/touch/round.ts). Los toques, los temporizadores y las fases se procesan en el mismo hilo, así que un dedo que se levanta al acabar la cuenta atrás queda dentro o fuera, sin estado intermedio.

A JavaScript solo cruzan las transiciones, no las posiciones de cada fotograma. Al cerrar la ronda, JavaScript recibe la lista de participantes, sortea con `resolveSelection`, monta el resultado y devuelve al hilo de UI la orden de revelarlo ([use-touch-round.ts](src/screens/touch/use-touch-round.ts)).

### Ruleta: inercia con solución exacta

El disco frena según `dω/dt = -(0,6·ω + 1,2)`: un término viscoso, que domina al principio, y un rozamiento seco, que lo detiene. [core/wheel.ts](src/core/wheel.ts) resuelve la ecuación de forma analítica, por lo que el recorrido y la duración se conocen al soltar el dedo y no dependen de los fotogramas por segundo.

Esa solución es la curva de un `withTiming` ([use-wheel-spin.ts](src/screens/wheel/use-wheel-spin.ts)). El giro arranca desde el worklet del gesto sin esperar a JavaScript, y en reposo no queda ningún bucle en marcha.

El disco, con sus porciones y textos, se graba en un `SkPicture` que solo se rehace si cambian las opciones o el tamaño. Al girar se anima la rotación de la vista que lo contiene ([wheel-disc.tsx](src/screens/wheel/wheel-disc.tsx)).

### Dados: tres dimensiones sobre un lienzo 2D

La orientación final se conoce antes de lanzar. [tumble.ts](src/screens/dice/tumble.ts) construye hacia atrás un vuelo con dos rebotes que termina en ella, con cuaterniones para el giro.

En cada fotograma, un worklet calcula la pose y graba la escena ([draw.ts](src/screens/dice/draw.ts)). La perspectiva de una cara plana es una matriz de 3x3, de modo que Skia dibuja los puntos ya deformados. Los cantos redondos salen de rodear el contorno convexo de las ocho esquinas. Los pinceles se crean una vez, y los trazados temporales se liberan al terminar de usarlos.

Ese contorno es un polígono y no una mezcla de rectas y arcos, por lo que se cuenta en [Lecciones aprendidas](#lecciones-aprendidas-465-mb-de-memoria-gráfica).

## Justicia del azar

- Las elecciones son uniformes y los repartos usan Fisher-Yates ([random.ts](src/core/random.ts)). En los equipos también se sortea cuál se queda con los sobrantes; si no, el A sería siempre el más numeroso.
- El reparto de Pajitas queda fijado al empezar la ronda. El turno en que se elige no cambia la probabilidad.
- El botón de la ruleta sortea el recorrido, no la velocidad. Entre ambos hay una relación no lineal, así que una velocidad uniforme favorecería unas porciones. El intervalo abarca dos vueltas enteras.
- Si el disco va a parar sobre una división, se corrige el recorrido unos grados sin cambiar la porción ganadora.
- Un giro con el dedo depende de la fuerza de quien lanza. Ahí no hay sorteo: manda el gesto.

El generador entra como parámetro `RandomSource`. Las pruebas usan uno sembrado y comparan las frecuencias con el valor crítico de chi cuadrado para p = 0,001. Eso valida los algoritmos. En la app la fuente es `Math.random`, cuya calidad depende del motor de JavaScript y que no sirve para usos criptográficos.

## Decisiones y compromisos

- **`expo-audio` en vez de `expo-av`.** `expo-av` está retirado desde el SDK 55.
- **Sin `expo-dev-client`.** Su menú se abre con tres dedos e interrumpía el modo Dedos. El build de depuración se conecta a Metro sin él, a cambio de perder el lanzador y el menú de desarrollo de Expo.
- **`android/` e `ios/` no se versionan.** Se generan desde `app.json` y los plugins de configuración.
- **Límite de rutas en Windows.** Expo sube el límite de ruta de CMake a 1024 caracteres, pero el Ninja que acompaña a CMake 3.22 falla a partir de 260. [Un plugin propio](plugins/with-cmake-default-object-path-max.js) devuelve a CMake su límite por plataforma.
- **Movimiento reducido.** Con el ajuste del sistema activo se mantienen los tiempos y el resultado. Los vuelos y rebotes pasan a fundidos, y la ruleta gira menos de una vuelta hasta la misma porción.
- **El color no identifica a nadie por sí solo.** Cada dedo lleva número y cada equipo, letra y forma. El contraste de la paleta se comprueba en [colors.test.ts](src/theme/colors.test.ts).
- **Sonidos e iconos generados por código.** Los scripts de [scripts/](scripts) no usan dependencias ni material de terceros.

## Ejecutar

Hace falta Node 22.13 o posterior y el [entorno de React Native para Android](https://reactnative.dev/docs/set-up-your-environment), con un emulador o un dispositivo. Expo Go no sirve: la app usa módulos nativos que no incluye.

```sh
npm ci
npm run android   # compila, instala y abre la app con Metro
npm start         # solo Metro, con la app ya instalada
```

En Windows, clona en una ruta corta, como `C:\dev\zaska`. Las rutas de los módulos nativos se acercan al límite de 260 caracteres aun con el plugin.

En macOS, `npm run ios` genera y compila el proyecto de iOS, todavía sin probar.

## Pruebas

```sh
npm run verify    # tipos, ESLint y Jest
```

Las pruebas cubren la lógica de `core`, los servicios (persistencia con datos corruptos, ajustes, hápticos y sonido), la máquina de estados de Dedos, el vuelo de los dados y la colocación de elementos en pantalla. No hay pruebas de componentes ni de extremo a extremo.

## Estado

| Entorno                          | Estado                                  |
| -------------------------------- | --------------------------------------- |
| Android 15 (API 35), en emulador | Los cuatro modos ejecutados y revisados |
| Android 17, en un Galaxy S23     | Los cuatro modos probados a mano        |
| iOS                              | Sin probar                              |

En el emulador se revisaron además una pantalla de 320 dp, texto al 200 % y movimiento reducido.

### Rendimiento

Build de producción en un Galaxy S23, con pantalla de 120 Hz (8,3 ms por fotograma), medido con `dumpsys gfxinfo` y `dumpsys meminfo`:

| Escena                | Mediana | Percentil 95 | Percentil 99 | Fotogramas tardíos |
| --------------------- | ------- | ------------ | ------------ | ------------------ |
| Ruleta, un giro       | 5 ms    | 6 ms         | 7 ms         | 0,6 %              |
| Pajitas, sacar una    | 5 ms    | 6 ms         | 15 ms        | 1,4 %              |
| Seis dados, 4 tiradas | 5 ms    | 8 ms         | 11 ms        | 7,5 %              |

El arranque en frío tarda unos 0,4 segundos. Al entrar y salir de Pajitas 160 veces, la memoria nativa subió hasta 117 MB, bajó a 101 MB y las vistas volvieron a su número inicial. Dedos no tiene medición propia, porque adb no puede simular varios dedos en un teléfono sin root.

## Lecciones aprendidas: 465 MB de memoria gráfica

En el emulador todo parecía correcto. En el Galaxy S23, la memoria gráfica subía con cada tirada de dados hasta unos 465 MB y no bajaba al salir de la pantalla. Parecía una fuga, pero se estabilizaba ahí: el comportamiento de una caché que se llena.

| Prueba                                          | Memoria gráfica |
| ----------------------------------------------- | --------------- |
| Versión inicial                                 | 465 MB          |
| Halo con degradado en vez de desenfoque         | 465 MB          |
| Recorte sin suavizado de bordes                 | 463 MB          |
| Caras proyectadas en código, sin matriz en 3D   | 459 MB          |
| Contorno como polígono y recorte de pocos lados | 50 MB           |

Los tres primeros cambios salieron de suposiciones. El primero redujo los fotogramas tardíos, pero ninguno tocó la memoria. La causa apareció con una compilación temporal que activaba cada parte del dibujo por separado: el halo y las caras no gastaban nada, y el contorno del dado, por sí solo, llevaba la memoria de 48 a 325 MB.

El contorno mezclaba rectas y arcos, y cambiaba en cada fotograma. La explicación más probable es que Skia no lo reconoce como convexo, lo dibuja en la CPU y guarda una textura por dado y fotograma. No está comprobado en el código de Skia; la mejora sí está medida.

- **Medir en un teléfono real.** El emulador no informaba de esa memoria.
- **Aislar antes de corregir.** Una compilación que separa las partes costó menos que tres intentos a ciegas.
- **Distinguir una fuga de una caché.** Repetir el ciclo muchas veces enseña si la memoria crece sin límite o se estabiliza. Aquí se estabilizaba, y aun así era demasiada.
- **Cuidar los trazados que cambian en cada fotograma.** En Skia, la forma importa tanto como la cantidad.

## Siguientes pasos

1. Probar en iPhone. iOS cancela los toques a partir del sexto dedo; la app ya sugiere Pajitas cuando ocurre.
2. Repetir las mediciones en un teléfono de gama media.
3. Ejecutar `npm run verify` en integración continua.
4. Añadir una prueba de extremo a extremo por modo.

Las reglas del proyecto están en [PRODUCT_PRINCIPLES.md](PRODUCT_PRINCIPLES.md), [DESIGN_PRINCIPLES.md](DESIGN_PRINCIPLES.md) y [CLAUDE.md](CLAUDE.md).
