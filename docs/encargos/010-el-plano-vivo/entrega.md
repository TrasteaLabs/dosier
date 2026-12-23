# 010 · Entrega

2026-12-23 · en `main` (085e233) · vuelta atrás: etiqueta `antes-010`

## Qué hace ahora
En el plano de la casa se ponen muebles y cosas guardadas. Se toca uno, se arrastra con el dedo y se pega a las paredes. Desde su panel se gira, se mide, se mueve con flechas o se quita. En la ficha de una cosa, «Marcar dónde está» la pone en el plano y «Ver en el plano» lleva a ella. Si una cosa acaba en otra habitación, la app pregunta si cambia también su ficha. Los muebles se pueden ocultar, y van en la copia y en el fichero del plano. Una estancia en L enseña su superficie. No usa internet ni pide permisos nuevos.

## Cómo verlo
1. Instalar la beta 0.12.0 desde Ajustes › Actualizaciones.
2. Casa › Plano de la casa, tocar una estancia y «Añadir aquí».

Capturas, con una casa inventada: [plano-claro.jpg](plano-claro.jpg), [plano-oscuro.jpg](plano-oscuro.jpg), [letra-grande.jpg](letra-grande.jpg)

## Comprobado
- `check`: 63 ficheros, 784 pruebas pasadas y 1 saltada.
- En el emulador (Android 16), con la casa del ejemplo: tres muebles y dos cosas, arrastrar, pegar a dos paredes, girar, flechas, pasar a otra estancia y contestar la pregunta, deshacer, ocultar, ir de la cosa al plano y volver, traer el ejemplo y recuperar el anterior. La copia, traída en limpio, vuelve entera. Claro, oscuro y letra al 200 %. Arrastrar va a 60 imágenes por segundo.
- La 0.12.0 encima de una 0.11.0 con plano: el plano queda igual, sin cosas, y el 3D sale.
- Auditoría de Impeccable: nada grave.
- Revisión, dos vueltas. La primera encontró un bloqueante, que una cosa «Por colocar» dejaba de verse al traer un fichero o quitar la planta. Está arreglado, igual que otros siete que no bloqueaban, casi todos de lo que pasa al traer, quitar y recuperar plantas. La segunda no encontró bloqueantes tras 85.000 pasos al azar.
- Con los arreglos ya puestos, otra pasada corta en el emulador: poner una cosa, darle tamaño, corregir su medida, traer un fichero y recuperar. Los dos últimos arreglos llevan sus tests, pero el revisor no los ha visto.

## Pendiente
- Del usuario: colocar los muebles de una habitación, marcar dos o tres cosas y decir si arrastrar va bien con el dedo.
- En el móvil real (el emulador no lo ve): el tacto del arrastre. TalkBack no se ha encendido.
- Sin arreglar, muy raro y sin perder nada: una cosa «Por colocar» puede volver a un sitio antiguo suyo si se quita la planta donde estuvo y se deshace.
- Si se deshace dos veces la misma importación, las cosas que solo traía el fichero quedan en «Por colocar».
- Para más adelante: GitHub sigue avisando de dependencias con fallos.

## Decisiones tomadas por el camino
- **Las copias.** El plan decía que una copia de la 0.12 entra en una versión anterior sin los muebles. No es así: la 0.10 y la 0.11 la rechazan, porque es de una versión más nueva. Los textos públicos y la 0023 dicen lo que pasa de verdad.
- **Una cosa sale una vez.** Si ha estado en varios sitios, vale el último que se tocó.
- **«Recuperar el plano anterior»** deja en «Por colocar» las cosas guardadas que solo estaban en el plano que se va.
- **Dos cosas sin medida** puestas seguidas en la misma estancia se separan 70 cm, para que una no tape a la otra.
- **Lo vendido, regalado o tirado** no se ve ni quita sitio, pero su marca sigue guardada.
- Decisión [0023](../../decisiones/0023-muebles-y-cosas-en-el-plano.md).

## Quién hizo qué
| Bloque | Quién | Modelo |
|---|---|---|
| 1 a 5, pruebas y arreglos | construcción | Opus |
| 6, rótulos y documentos | rutinario, repasado por la construcción | Sonnet |
| Revisión | revisor | Opus |

Reparto por modelo (de `consumo.py`): Opus 97 % (11 % en el revisor), Sonnet 2 % · Uso semanal: 55 % → 59 %, contando lo que gastaran otras sesiones

## Para la casa
- Con dos sesiones compilando a la vez el PC se queda sin memoria. Gradle falla con errores distintos cada vez y los tests dan rojos falsos. Sale bien con `--no-daemon --max-workers=2` en Gradle, `--maxWorkers=2` en los tests y el emulador cerrado.
- Al levantar el dedo, la posición buena es la de ese momento, no la del último movimiento: en Android se quedaba hasta 16 px atrás.
- Una regla sobre copias entre versiones se comprueba en el código antes de escribirla en el plan.
