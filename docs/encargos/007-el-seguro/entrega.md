# 007 · Entrega

2026-12-23 · en `main` (c2edf39) · vuelta atrás: etiqueta `antes-007`

## Qué hace ahora
Cada vehículo tiene su bloque «Seguro», con compañía, cobertura, lo que sale al año, hasta cuándo, la póliza para copiar y el teléfono de asistencia, que llama con un toque. «Renovar» guarda el año nuevo con su cuota y su papel sin tocar el anterior, y «Años anteriores» dice cuánto subió o bajó cada uno. La fecha «Seguro hasta» que ya había pasa sola al bloque. Desde Inicio se renueva directamente, y el buscador encuentra el vehículo por la compañía y la póliza. Ajustes › Avisos dice cuál es el próximo y envía uno de prueba. De una avería resuelta se apunta la reparación con los datos ya puestos.

## Cómo verlo
1. Instalar la beta de la 0.9.0 desde Ajustes › Actualizaciones, con «Recibir versiones beta» encendido.
2. Abrir un vehículo y tocar «Renovar» en «Seguro». Si no tiene seguro, «Añadir dato» › «Seguro».
3. En Ajustes › Avisos, con los avisos encendidos, «Enviar un aviso de prueba».

Capturas: [seguro-claro.jpg](seguro-claro.jpg), [seguro-oscuro.jpg](seguro-oscuro.jpg), [seguro-letra-200.jpg](seguro-letra-200.jpg)

## Comprobado
- `check`: 43 ficheros, 447 pruebas pasadas y 1 saltada. El de GitHub, en verde antes de fusionar.
- En el emulador (Android 16), con datos inventados: la 0.9.0 encima de una 0.8.0 conserva la fecha en el bloque; renovar con un papel, que sale en el bloque, en «Papeles» y en Documentos; años anteriores; borrar y deshacer; llamar a asistencia; el próximo aviso coincide con lo programado en Android y el de prueba llega; de avería a reparación; copia, app vacía y traerla, todo igual. Claro, oscuro y letra al 200 %.
- En el navegador: las hojas y el bloque a 320, 360 y 390 px, en claro y oscuro.
- Auditoría de Impeccable: nada grave.
- Revisión, una vuelta: ningún bloqueante, 2 importantes y 4 menores, todos arreglados. Borrar una ITV ya no pisa una próxima puesta a mano ni devuelve un día equivocado. No se puede guardar mientras llega el papel elegido, ni borrar mientras se guarda. «Llega en un momento» se quita cuando el aviso ya ha salido. Con dos teléfonos escritos se llama al primero.
- Comprobación de esos arreglos, con dos agentes que intentaron romperlos y 6.000 secuencias de ITV al azar contra la versión anterior. Encontraron que uno de los arreglos cambiaba una fecha puesta a mano y que un teléfono escrito «91/123 45 67» o con «(24 h)» detrás se marcaba mal. Corregido, sin una segunda revisión general. Los últimos cambios de la ITV se han probado solo con tests.

## Pendiente
- Del usuario: en su móvil, dar de alta el seguro de un vehículo con su renovación y probar el aviso de prueba. Decidir si la 0.9.0 pasa a estable.
- En el móvil real (el emulador no lo ve): que los avisos lleguen con el ahorro de batería del fabricante, y el escáner.
- Queda sin resolver, y es raro: con varias ITV corregidas, borradas y deshechas seguidas (cuatro pasos o más), la próxima puede no volver a la de antes. En la prueba al azar pasó en unas 2 de cada 100 secuencias, igual que en la versión anterior. La ficha siempre deja ver la fecha y cambiarla.
- Para más adelante: si llega un «Compartir» mientras la galería entrega unas fotos, esas fotos acaban en la ficha de lo compartido (ya pasaba). Sumar el seguro a los gastos por año ya está hecho, en el arreglo 1. GitHub avisa de 3 dependencias con fallos de seguridad moderados, sin mirar.

## Decisiones tomadas por el camino
- Los papeles se enlazan al vehículo y a su periodo. Para crearlos desde el seguro se amplió la capa de papeles del núcleo. Decisión [0020](../../decisiones/0020-el-seguro-ano-a-ano.md).
- Al renovar, la fecha de fin es obligatoria; en lo demás basta con un dato. El papel se guarda sin fecha de caducidad, para que no avise dos veces.
- El próximo aviso dice «hacia las 10:00», que es cuando salen, y no las 9:00 del ejemplo del plan.
- `src/app/mudanza.test.ts` se tocó, aunque el plan decía que no: exigía que todas las tablas de hoy existieran ya en la 0.5.0. La copia que trae no ha cambiado.
- Dosier sale dos veces al compartir porque Android repite arriba las apps más usadas, como hace con Drive o Fotos. No es un fallo de la app y no se ha tocado.
- Al probar con la letra grande salió que los iconos se cortaban en Android desde la 0.6.0. Arreglado.
- El bloqueo mientras llega un papel se puso también en «Añadir», que tenía el mismo fallo.

## Quién hizo qué
| Bloque | Quién | Modelo |
|---|---|---|
| 1 a 6, pruebas y arreglos | construcción | Opus |
| 7 | rutinario | Sonnet |
| Revisión, una vuelta | revisor | Opus |
| Comprobar los arreglos de la revisión | dos agentes | Opus |

Reparto por modelo (de `consumo.py`): Opus 98 % (11 % en subagentes), Sonnet 3 %, con redondeo · Uso semanal: 35 % → 37 %, contando lo que gastaran otras sesiones

## Para la casa
- El navegador no enseña lo que hace Android con la letra del sistema grande. Los iconos cortados llevaban tres versiones así y solo se vieron en el emulador.

## Arreglo 1 · El seguro en los gastos del año
2026-12-23 · en `main` (d948c4b) · vuelta atrás: etiqueta `antes-007-arreglo-1` · [plan](arreglo-1.md)

**Qué hace ahora.** «Gasto en <año>» y la cifra del año anterior cuentan el seguro, y debajo se dice qué parte es. En la lista de cada año hay una fila «Seguro» que abre su bloque de la ficha, y un filtro «Seguro». Un vehículo sin apuntes también tiene historial si su seguro lleva cuota. Se ve en la ficha de un vehículo, en «Historial» › «Ver todo».

Capturas: [gasto-claro.jpg](gasto-claro.jpg), [gasto-oscuro.jpg](gasto-oscuro.jpg)

**Comprobado.** `check` con 45 ficheros, 457 pruebas pasadas y 1 saltada. En el emulador, con datos inventados: las cifras del resumen cuadran con las filas, la fila abre el bloque «Seguro» con y sin foto, «atrás» vuelve al mismo sitio, y el vehículo sin apuntes enseña su seguro. Claro, oscuro y letra al 200 %. No se ha pasado la auditoría de Impeccable, porque la fila es la misma pieza que las demás.

**Revisión, una vuelta.** Ningún bloqueante. Arreglado: con el filtro «Seguro» puesto, lo que se apuntaba no se veía; y en una ficha corta con foto, el bloque quedaba más abajo al cargarse la imagen. El primero se ha probado solo con tests.

**Decisiones.**
- Una fila por periodo, no por año, en la fecha en que empieza. Si no tiene fecha de inicio, la fila enseña la de fin, no la calculada.
- Un seguro con cuota pero sin ninguna fecha no cuenta, así que tampoco saca la fila, el filtro ni el historial.
- La ficha de un vehículo sin apuntes no llevaba al historial. Ahora ofrece «Ver todo» si hay seguro que sumar.
- La fila de un año anterior abre el bloque, pero «Años anteriores» sigue plegado.

**Quién.** Los tres bloques, la construcción (Opus); el 3 eran unas líneas y no se delegó. La revisión, el revisor (Opus). Reparto: Opus 100 % (24 % en subagentes) · Uso semanal: 37 % → 40 %, contando lo que gastaran otras sesiones.
