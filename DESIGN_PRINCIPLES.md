# Principios de diseño

Los valores viven en `src/theme`. Este documento explica cómo usarlos.

## La idea: el zas

La pantalla está casi apagada hasta que el azar decide. Entonces un bloque de color plano, sin degradado, entra de golpe con el resultado en tinta negra y letra enorme. Ese contraste entre silencio e impacto es la identidad de Zaska.

Consecuencias:

- En reposo hay negro, tipografía grande y un solo acento: el del modo.
- El color lleno se reserva para la acción principal, la opción seleccionada y el resultado.
- El glow se reserva para lo que está vivo (un dedo apoyado, un disco girando, un dado en el aire) y para quien acaba de ganar. Botones, títulos, tarjetas e iconos no brillan.
- Los modos se distinguen por color y por composición. No hay cuadrículas de tarjetas idénticas, fondos con degradado ni bordes decorativos.
- El bloque de resultado cubre como mucho media pantalla de forma sostenida, para no deslumbrar en una sala a oscuras.

## Color

| Token                | Valor   | Sobre fondo | Sobre superficie | Sobre superficie elevada | Uso                                  |
| -------------------- | ------- | ----------- | ---------------- | ------------------------ | ------------------------------------ |
| `background`         | #07070C |             |                  |                          | Fondo de toda pantalla               |
| `surface`            | #14141C |             |                  |                          | Pistas de controles, zonas agrupadas |
| `surfaceRaised`      | #22222E |             |                  |                          | Botón secundario, estado pulsado     |
| `text`               | #F5F5F7 | 18,46       | 16,82            | 14,43                    | Texto principal                      |
| `textSecondary`      | #A9A9B8 | 8,67        | 7,90             | 6,78                     | Apoyo                                |
| `border`             | #6E6E80 | 4,03        | 3,67             | 3,15                     | Contorno de campos editables         |
| `modeAccents.touch`  | #C6FF3D | 17,01       | 15,50            | 13,30                    | Dedos                                |
| `modeAccents.wheel`  | #FF4F8B | 6,45        | 5,88             | 5,05                     | Ruleta                               |
| `modeAccents.straws` | #FFB224 | 11,15       | 10,16            | 8,71                     | Pajitas                              |
| `modeAccents.dice`   | #3DDCFF | 12,33       | 11,23            | 9,64                     | Dados                                |
| `win`                | #3DF5A0 | 14,13       | 12,88            | 11,05                    | A salvo, ganador                     |
| `lose`               | #FF6259 | 6,84        | 6,23             | 5,35                     | Reto, castigo, borrar                |

Son ratios de contraste WCAG 2. Mínimos: 4,5 para texto y 3 para contornos de controles. Sobre cualquier acento o color de participante el texto es `onAccent` (#07070C), nunca blanco; el caso más bajo es 5,23. `src/theme/colors.test.ts` lo comprueba.

### Participantes y equipos

`participantColors` tiene 12 colores, ordenados para que los primeros sean los más distintos entre sí. `participantColor(i)` recicla la paleta.

El color solo no identifica a nadie. Con visión normal, la pareja más parecida está a 14 ΔE2000; simulando protanopia, violeta y azul bajan a 0,9, y con deuteranopia, lima y amarillo a 1,6. Por eso:

- Cada participante lleva su número o su puesto.
- Cada equipo lleva letra y forma (`teamIdentities`): A círculo, B triángulo, C cuadrado, D rombo.
- Cada porción de la ruleta lleva texto y una línea de separación.
- Salvarse y perder se dicen con palabras y se dibujan con formas distintas.

## Tipografía

Fuente del sistema: no hay carga al arrancar y respeta el tamaño de texto del usuario.

| Variante  | Tamaño / línea | Peso | Uso                                                    |
| --------- | -------------- | ---- | ------------------------------------------------------ |
| `hero`    | 88 / 92        | 900  | El resultado                                           |
| `display` | 44 / 48        | 900  | Nombre de modo en el inicio, resultado con texto largo |
| `title`   | 24 / 30        | 800  | Título de pantalla                                     |
| `label`   | 17 / 22        | 700  | Botones, opción activa                                 |
| `body`    | 17 / 24        | 400  | Instrucciones                                          |
| `caption` | 14 / 19        | 500  | Contadores y notas                                     |

Nada por debajo de 14. Sin mayúsculas sostenidas. Un resultado largo pasa a `display` y se parte en líneas; no se corta.

## Espacio y forma

- `spacing`: 4, 8, 12, 20, 32, 48. Dentro de un grupo, `sm` o `md`; entre grupos, `xl`; margen lateral, `lg`.
- `radii`: 8, 14, 24 y cápsula. Los controles usan `md`. Acompaña los radios con `borderCurve: 'continuous'`.
- Objetivo táctil mínimo de 48 dp, con 8 dp entre objetivos vecinos. Entre las opciones de un `SegmentedControl` bastan 4: con 8, seis no caben en 320 dp.
- La acción principal va abajo, al alcance del pulgar. Lo que se arrastra se separa al menos 24 dp de los bordes laterales, donde Android reserva el gesto de volver.

## Movimiento

| Token              | Valor             | Uso                                    |
| ------------------ | ----------------- | -------------------------------------- |
| `durations.press`  | 120 ms            | Respuesta al pulsar                    |
| `durations.state`  | 180 ms            | Cambio de estado                       |
| `durations.enter`  | 260 ms            | Entrada o salida de un elemento        |
| `durations.impact` | 320 ms            | El zas                                 |
| `easings.out`      | 0.23, 1, 0.32, 1  | Entradas y salidas                     |
| `easings.inOut`    | 0.77, 0, 0.175, 1 | Desplazamiento en pantalla             |
| `springs.settle`   | 400 ms, 1         | Asentar sin rebote                     |
| `springs.snap`     | 400 ms, 0,8       | Tras soltar un gesto, con su velocidad |
| `springs.impact`   | 500 ms, 0,55      | Solo lo que gana o aterriza            |

- Lo que toca un dedo usa spring y conserva la velocidad. El resto usa timing.
- Las simulaciones (inercia de la ruleta, vuelo de dados y moneda) siguen su física, no estos tokens.
- Nada aparece desde escala 0: empieza en 0,9 o más, con opacidad.
- Las pantallas y los controles de uso repetido no tienen animación de entrada.
- Ningún destello supera 3 veces por segundo (WCAG 2.3.1).

### Reducir movimiento

Con `useReducedMotion()` activo, el resultado y su ritmo se mantienen; cambia cómo se cuentan:

- Fuera escalas, rebotes, pulsos en bucle y desplazamientos: se sustituyen por fundidos.
- La ruleta gira menos de una vuelta, y dados y moneda muestran el resultado con un fundido.
- La cuenta atrás se ve como número.

## Hápticos y sonido

Las pantallas dicen qué ha pasado con `playFeedback(evento)`. El servicio decide cómo se siente.

| Evento      | Cuándo                        | iOS            | Android        | Sonido       |
| ----------- | ----------------------------- | -------------- | -------------- | ------------ |
| `tap`       | Botón pulsado                 | selección      | `Virtual_Key`  | No           |
| `select`    | Cambio de opción              | selección      | `Clock_Tick`   | No           |
| `join`      | Un dedo se une                | impacto ligero | impacto ligero | Nota breve   |
| `tick`      | El puntero cruza una división | selección      | `Clock_Tick`   | Clic seco    |
| `countdown` | Paso de la cuenta atrás       | impacto ligero | impacto ligero | Pulso        |
| `roll`      | Se lanza algo                 | impacto ligero | impacto ligero | Agitar       |
| `land`      | Un dado o la moneda aterriza  | impacto medio  | impacto medio  | Golpe        |
| `reveal`    | Resultado neutro              | impacto medio  | impacto medio  | Acorde corto |
| `win`       | Hay ganador o elegido         | éxito          | éxito          | El zas       |
| `lose`      | Toca reto o castigo           | error          | error          | Golpe grave  |

- Se emite en el mismo instante que el cambio visual que lo causa.
- Un evento por causa. Si varios dados aterrizan a la vez, suena uno.
- `tick` se limita a uno cada 40 ms; por encima de esa velocidad se pierden, no se acumulan.
- En Android, `Clock_Tick` y `Virtual_Key` existen en todas las versiones. `Segment_Tick` exige Android 14 y falla en las anteriores.
- En iOS el sonido respeta el interruptor de silencio. En Android sigue el volumen multimedia, no el modo del timbre. En los dos se mezcla con la música que ya suene y dura menos de 1 segundo.
- Vibración y sonido se apagan por separado. Nunca son la única señal: todo se entiende en silencio y sin vibración.

## Accesibilidad

- Todo control tiene rol, nombre y estado. Un icono sin texto lleva `accessibilityLabel`.
- El resultado se anuncia con `AccessibilityInfo.announceForAccessibility`: "Gana el dedo 3", "Sale Pizza".
- Lo que se hace con un gesto también se hace con un botón: girar, lanzar, destapar. Dedos es la excepción, porque el gesto es el juego.
- El texto crece con el ajuste del sistema. Usa `minHeight`, no `height`, y deja que las etiquetas ocupen dos líneas.
- El contenido de Skia es invisible para los lectores de pantalla: su contenedor describe lo que muestra.
