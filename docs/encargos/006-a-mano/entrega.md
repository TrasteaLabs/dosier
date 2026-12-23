# 006 · Entrega

2026-12-23 · en `main` (7e4a1d9) · vuelta atrás: etiqueta `antes-006`

## Qué hace ahora
Inicio nombra lo primero que vence, y «Lo que vence» dice qué es y de qué, en Vencido, Este mes y Más adelante. La ficha del vehículo tiene «Lo siguiente», con lo que toca por fecha y por kilómetros. Los papeles se reconocen por su primera página, se ordenan y se envían a otra app con un nombre que se entiende. Se pueden añadir varias fotos o archivos de golpe. El buscador mira también en los papeles, los datos propios y el historial, y dice dónde lo ha encontrado. En Casa se abre cada habitación y categoría, se crean al elegirlas, y lo vendido o regalado tiene su lista en «Ya no están».

## Cómo verlo
1. Instalar la beta de la 0.8.0 desde Ajustes › Actualizaciones, con «Recibir versiones beta» encendido.
2. Abrir un documento y tocar el icono de compartir de arriba.
3. Buscar una matrícula sin espacios o una palabra de una factura.

Capturas: [inicio.jpg](inicio.jpg), [vehiculo.jpg](vehiculo.jpg), [documento.jpg](documento.jpg)

## Comprobado
- `check`: 38 ficheros, 395 pruebas pasadas y 1 saltada. El de GitHub, en verde antes de fusionar.
- En el emulador (Android 16): miniatura de un PDF normal y de uno de 50 páginas; el que lleva contraseña y el roto se quedan con su icono; enviar un documento de tres páginas, que salen como «Seguro del hogar 1.pdf», 2 y 3; compartir hacia Dosier cuatro archivos a la vez, y tres hacia un documento que ya existía, tocando dos veces sin duplicar; cinco fotos de golpe.
- En el navegador, con una casa inventada: todas las pantallas en claro y oscuro, a 360 y 412 px y con la letra al 200 %, y la app vacía. Sin errores ni nada que se salga de lado, y al volver atrás la lista queda donde estaba.
- Auditoría de Impeccable, con axe en todas las pantallas: nada grave. Un aviso menor sin arreglar, el título grande queda fuera de las regiones que anuncia el lector de pantalla.
- Revisión, una vuelta: ningún bloqueante, 1 importante y 5 menores, todos arreglados. Tocar dos veces al compartir ya no duplica. La copia avisa si se importa en una versión anterior que perdería el orden. «Contrato v1.2» se envía con su `.pdf`. Los códigos con guiones se encuentran sin ellos. Cambiar el nombre y pulsar «Enviar» lo guarda. Y hay una prueba de que el orden de las páginas vuelve con la copia.
- La actualización desde versiones anteriores está probada con tests, no en el emulador.

## Pendiente
- Del usuario: decidir si la 0.8.0 pasa a estable.
- En el móvil real (el emulador no lo ve): enviar un papel por las apps de mensajería y correo de cada día.
- Rehacer las capturas de Dosier en la web de Trastea Labs, que son de antes de este encargo.
- Para más adelante: con la letra al 200 %, «Documentos» se recorta en la barra de abajo; el menú de compartir ofrece Dosier dos veces; retocar las novedades de una versión que ya es estable lanza una beta que acaba en rojo, sin publicar nada; GitHub avisa de 3 dependencias con fallos de seguridad moderados, sin mirar.

## Decisiones tomadas por el camino
- Ordenar páginas pidió una columna nueva (migración 5 del núcleo) y la versión 3 de su copia. Las copias antiguas entran igual y en su orden. Decisión [0019](../../decisiones/0019-ver-ordenar-y-enviar-papeles.md).
- Lo que toca por kilómetros solo encabeza Inicio si ya toca o si no hay otra cosa. «Este mes» es el mes natural.
- Las miniaturas de PDF las pinta el lector de Android. En el navegador se queda el icono, y «Enviar» descarga el archivo.
- Varias fotos o archivos entran todos o ninguno.
- El buscador lee todo una vez y filtra mientras se escribe. Junta matrículas y códigos sin sus signos.
- «Mi casa» se queda sin foto. El botón flotante se aparta al bajar y no sale en las pantallas vacías.
- Las notas de cada versión salen de `docs/novedades/`, escritas para quien usa la app.

## Quién hizo qué
| Bloque | Quién | Modelo |
|---|---|---|
| 1 a 6, pruebas y arreglos | construcción | Opus |
| 7 | construcción, y rutinario para esqueletos, vacíos y limpieza | Opus y Sonnet |
| 8 | rutinario | Sonnet |
| Revisión, una vuelta | revisor | Opus |

Reparto por modelo (de `consumo.py`): Opus 95 % (10 % en la revisión), Sonnet 6 %, con redondeo · Uso semanal: 28 % → 32 %, contando lo que gastaran otras sesiones

## Para la casa
- El emulador `PersonalOS` lo tenía abierto otra sesión y el PC estaba sin memoria por una compilación de otro proyecto. Esperar costó cerca de media hora. Lo resolvió un mensaje a esa sesión, que conviene mandar al principio. Un AVD propio, creado y borrado en el momento, funciona bien.
- Con el PC sin memoria, el `check` volvió a dar un rojo falso («no existe» un fichero que sí está), como en el 005.
- Para probar «Compartir», `adb` no puede dar permiso sobre los archivos. Hay que hacerlo desde la app Archivos.
