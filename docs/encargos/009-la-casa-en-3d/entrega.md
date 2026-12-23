# 009 · Entrega

2026-12-23 · en `main` (cfcbefc) · vuelta atrás: etiqueta `antes-009`

## Qué hace ahora
Desde «Plano de la casa», «Ver en 3D» levanta la casa como una maqueta sin techo. Se ve una planta o la casa entera. Un dedo la gira, dos la acercan y la mueven, y hay botones para girar, acercar, alejar y centrar. Las paredes que tapan bajan solas, así que el interior se ve siempre. Al tocar una estancia salen sus medidas y de dónde viene cada una, y de ahí se va al plano a corregirla. No guarda nada nuevo y no usa internet.

## Cómo verlo
1. Instalar la beta 0.11.0 desde Ajustes › Actualizaciones.
2. Casa › Plano de la casa › Ver en 3D, con al menos una estancia colocada.

Capturas, con una casa inventada: [casa-claro.jpg](casa-claro.jpg), [planta-oscuro.jpg](planta-oscuro.jpg), [estancia.jpg](estancia.jpg)

## Comprobado
- `check`: 59 ficheros, 694 pruebas pasadas y 1 saltada.
- En el emulador (Android 16, con los gráficos del PC), con la casa de dos plantas del ejemplo: entrar desde el plano, girar, acercar, desplazar, centrar, cambiar de planta, toda la casa y tocar estancias. Desde arriba coincide con el plano, con las puertas en su sitio y sin espejo. Una medida corregida cambia la maqueta. Plano vacío, claro, oscuro, letra al 200 %, apaisado y volver a la app tras salir.
- Veinte entradas y salidas, y otras veinte, sin que la memoria crezca.
- La 0.11.0 encima de una 0.10.0 con plano: el plano queda igual, letra por letra, y el 3D sale. Los mismos permisos que antes.
- Sin WebGL, y cuando el sistema se lleva el dibujo, probado en el navegador. Si vuelve, se redibuja. Si no, se dice y queda la lista.
- Pesos (`npx vite build`): three va en un trozo aparte, de 533 kB (132 kB comprimido), que solo se pide al abrir la maqueta. El de entrada pasa de 793 a 817 kB (de 249 a 258 kB comprimido), y es código propio.
- Auditoría de Impeccable: nada grave.
- Revisión: sin bloqueantes. Arreglados los ocho fallos que encontró, con tests en los principales. Los de más peso eran cristales que se quedaban en el aire al bajar su pared y puertas tapiadas entre estancias casi pegadas. También la leyenda de los números, el rótulo de la escalera de arriba, girar el móvil a mitad de un giro, el fondo cortado en la tablet y la vuelta al plano, que pedía dos «atrás». Además, con la app detrás ya no se da el dibujo por perdido. Tras los arreglos se repasó en el emulador la vista de toda la casa, el toque y la vuelta al plano, sin una segunda revisión.

## Pendiente
- Del usuario: abrir la maqueta de su casa en el móvil y decir si se mueve con soltura y se entiende.
- En el móvil real (el emulador no lo ve): la soltura al girar.
- TalkBack no se ha encendido. La maqueta se le presenta como una imagen con su descripción, y la lista de debajo dice cada estancia con sus medidas.
- Queda sin arreglar, y es raro: en apaisado o en la tablet, una casa muy alargada se sale por los lados al girarla, y se ve entera al alejar. Un fichero de plano en el tope de lo que se admite (200 tramos con 40 huecos cada uno) podría tumbar el 3D en un móvil. No es una casa real.
- Para más adelante: GitHub sigue avisando de 3 dependencias con fallos moderados.

## Decisiones tomadas por el camino
- **Las paredes.** Las fachadas que quedan entre quien mira y el interior bajan a 40 cm, y los tabiques van siempre bajos. Así no hace falta un botón «Paredes bajas».
- **Sin sombras.** El plan las dejaba a lo que aguantara el móvil, y en el emulador no se puede medir.
- **Un fallo de la 0.10.0, arreglado.** Con el dedo, tocar una estancia en el dibujo del plano no abría su hoja. La abría y el propio toque la cerraba. Salió al probar lo mismo en la maqueta y está arreglado en los dos sitios.
- **Los números con la letra grande.** El círculo no crecía con la cifra en Android. También arreglado en los dos.
- **La escalera** sube hacia la derecha o hacia abajo del plano, porque el plano no guarda el sentido. El forjado entre plantas es de 300 mm, de costumbre.
- **Nombres que no caben.** Sale un número y la lista de debajo dice cuál es, como en el plano.
- three 0.187 y no la 0.188, que llevaba dos días publicada.
- Decisión [0022](../../decisiones/0022-la-casa-en-3d.md).

## Quién hizo qué
| Bloque | Quién | Modelo |
|---|---|---|
| 1 a 4, demo, pruebas y arreglos | construcción | Opus |
| 5, documentos | rutinario, repasado por la construcción | Sonnet |
| Revisión | revisor | Opus |

Reparto por modelo (de `consumo.py`): Opus 97 % (15 % en el revisor), Sonnet 3 % · Uso semanal: 49 % → 53 %, contando lo que gastaran otras sesiones

## Para la casa
- Un toque simulado en el navegador no es el de un dedo. En Android el clic llega después de levantar el dedo y cae en lo que se acabe de abrir. Lo que se abre al tocar un dibujo se prueba con `adb shell input tap`.
- En el emulador, sin `-gpu host` la app se arrastra. Con la letra grande de Android, `em` y `rem` no crecen, y `lh` y `ch` sí.
