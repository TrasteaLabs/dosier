# 005 · Entrega

2026-12-22 · en `main` (b5469c6) · vuelta atrás: etiqueta `antes-005`

## Qué hace ahora
La copia de seguridad funciona con cientos de megas, se guarda donde se elija con «Guardar como» y la app la recuerda si hace un mes de la última. Cerrar «Añadir» sin querer no tira lo escrito ni lo escaneado, porque ofrece «Recuperar». Las fechas de la ITV y los kilómetros al año salen bien también al corregir o borrar un apunte. Lo ya renovado deja de reclamar atención. Se pueden compartir varios archivos a la vez con la app, y cuando algo falla, lo dice.

## Cómo verlo
1. Instalar la beta de la 0.7.0 desde Ajustes › Actualizaciones, con «Recibir versiones beta» encendido.
2. Ajustes › Copia de seguridad › «Crear copia y guardarla», y elegir dónde.
3. «Añadir», una foto, cerrar la hoja y tocar «Recuperar».

Capturas: [vence.jpg](vence.jpg), [itv.jpg](itv.jpg), [compartir-diez.jpg](compartir-diez.jpg)

## Comprobado
- `check`: 34 ficheros, 364 pruebas pasadas y 1 saltada, sin errores de lint ni de tipos.
- En el emulador, con datos inventados: de la 0.6.0 a la 0.7.0 sin perder nada; copia e importación de 300 MB con datos idénticos y la memoria por debajo de 225 MB; cancelar «Guardar como» no cuenta como copia; importar sin sitio lo dice y no toca los datos; diez archivos compartidos a la vez, uno de ellos HEIC; «Añadir» con dos fotos, cerrado y recuperado; una copia guardada encima de otra mayor queda válida; lo compartido se vuelve a ofrecer si la app se cierra antes de guardar; los avisos llegan también tras reiniciar.
- En el navegador: fallos forzados de lectura y de escritura, corregir la fecha de una ITV, claro y oscuro.
- Revisión, primera vuelta: 2 fallos bloqueantes (no se leían copias de más de 2 GB, y guardar encima de una copia mayor la dejaba estropeada), 7 importantes y 9 menores, todos arreglados.
- Revisión, segunda vuelta: sin fallos bloqueantes, con 4 importantes y 2 menores. Arreglados cinco. Al corregir una ITV, la próxima sale bien también con apuntes de antes de la 0.7 y respeta la fecha puesta a mano. Al compartir varias veces, salir de un envío enseña el que esperaba y lo dejado no vuelve a salir. Y «Añadir» no se cierra mientras prepara una foto. El sexto está en «Para más adelante». Los de la ITV y los de compartir tienen tests, y los de compartir se han recorrido también en el emulador. El de la foto está hecho sin prueba propia. Ninguno lo ha mirado ya otro revisor.

## Pendiente
- Del usuario: decidir si la 0.7.0 pasa a estable y hacer la primera copia con «Crear copia y guardarla».
- En el móvil real (el emulador no lo ve): el escáner, los avisos con el ahorro de batería del fabricante y las fotos HEIC de la cámara.
- Para más adelante: «Documento» se parte a 320 px de ancho en «Añadir»; «Apuntado: itv pasada» sale en minúsculas; quedan 7 avisos de seguridad en herramientas de desarrollo que piden saltos de versión mayor (ninguno en la app); la decisión 0010 habla de una «fase 5» que ya no existe.
- Fallo menor sin arreglar: si se apunta una ITV con el día equivocado, luego otra con el bueno (anterior) y se borra la primera, la próxima vuelve a la de antes de las dos. Avisa antes de tiempo, nunca tarde, y se corrige en la ficha.
- Si llegan dos envíos y Android cierra la app antes de guardar ninguno, solo se vuelve a ofrecer el último. Los originales siguen en la otra app.

## Decisiones tomadas por el camino
- La copia se lee en trozos de 128 KB, cuatro a la vez, y tiene un tope de 4 GB. El índice del `.zip` lo lee código propio, no `Unzip` de fflate. Está en la decisión [0018](../../decisiones/0018-la-copia-por-trozos.md).
- Los `.zip` a medias van a una carpeta propia y no a la caché, porque Android la vacía si falta sitio.
- La ITV anterior no se podía deducir del historial, así que hay una migración nueva (la 4) y versión 3 de la copia de Vehículos. Las copias antiguas siguen entrando.
- Para ordenar lo que vence, 1.000 km cuentan como 30 días.
- Un mantenimiento pasado ofrece «Apuntar lo hecho» en vez de una fecha nueva.
- Lo compartido propone el nombre del archivo, que se puede cambiar.
- Un envío compartido que se deja sin guardar ya no se vuelve a ofrecer si Android cierra la app.
- Pulsar atrás dos veces seguidas justo después de cerrar una hoja sale de la pantalla y pierde el «Recuperar».
- Se quitó `src/core/ui/dialogs.rules.test.ts`, porque vigilaba los `<dialog>` nativos y ya no hay ninguno.

## Quién hizo qué
| Bloque | Quién | Modelo |
|---|---|---|
| 1 a 6, pruebas y arreglos | construcción | Opus |
| 7 | rutinario | Sonnet |
| Revisión, dos vueltas | revisor | Opus |

Reparto por modelo (de `consumo.py`): Opus 99 % (13 % en las revisiones), Sonnet 1 % · Uso semanal: 21 % → 28 %

## Para la casa
- El PC se quedó sin memoria varias veces por compilaciones y pruebas de otros proyectos a la vez. El `check` dio dos rojos falsos («no existe» un fichero que sí está) y el emulador se bloqueó.
- En la segunda vuelta, una búsqueda del revisor abrió por error un fichero con datos reales que estaba vetado y vio dos líneas. No se han usado ni están en el repo. Al revisor conviene darle ya excluidos esos ficheros.
- La Bandeja no tiene una etiqueta neutra para «hay que probarlo con el móvil en la mano», y la suya no puede ir en un repo público. En `ESTADO.md` esas tareas van como `[sofá]`.
