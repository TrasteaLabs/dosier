# 007 · Arreglo 1 · El seguro en los gastos del año

Aprobado: 2026-12-23 · Uso semanal al empezar: 37 %

## Qué se quiere y por qué
El historial de un vehículo dice lo que ha costado cada año, pero solo suma los apuntes (revisiones, ITV, repostajes). El seguro, que suele ser el gasto fijo más grande, se queda fuera. Quien usa la app quiere que el gasto del año lo incluya. La entrega de la 007 lo dejó propuesto y sin hacer.

Va dentro de la 0.9.0, que sigue en beta. No sube la versión.

## Qué no entra
- Cambios en los datos: ni migración ni versión nueva de la copia.
- Repartir la cuota entre dos años naturales.
- Gráficas o comparativas nuevas.

## Cómo se hace

### Cómo está hoy (comprobado el 23/12/2026)
- `yearSummary` (`src/modules/vehicles/events.ts`, hacia `:534`) calcula `spentCents` y `previousSpentCents` solo con los apuntes.
- `HistoryScreen.tsx` pinta «Gasto en <año>» con esas cifras, y en cada año un total que suma `costCents` de los apuntes que se ven (hacia `:106`). Sin apuntes enseña la pantalla vacía.
- El seguro tiene `yearlyCents` y `listInsurance` en `src/modules/vehicles/insurance.ts`.

### La regla
- Lo que sale al año de un periodo (`yearlyCents`) cuenta entero en **el año en que empieza**. Si no tiene fecha de inicio, un año antes de su fecha de fin. Sin ninguna de las dos, no cuenta.
- Un periodo sin cuota no suma. Los borrados tampoco.
- Dos periodos que empiezan el mismo año suman los dos.

### En pantalla
- «Gasto en <año>» y la cifra del año anterior incluyen el seguro. Debajo, una nota corta con la parte que es seguro, solo si la hay.
- En la lista de cada año, una fila «Seguro» con la compañía y lo que salió ese año. Al tocarla se abre la ficha del vehículo en su bloque «Seguro». El total del año la incluye.
- Los filtros por tipo ganan «Seguro» cuando hay algún periodo con cuota. Con «Todo» sale junto a los apuntes.
- Un vehículo sin apuntes pero con un seguro con cuota ya no enseña la pantalla vacía.
- Un año que solo tiene seguro también sale en la lista.
- La suma vive en un solo sitio, fuera de la pantalla, para que el resumen y la lista no puedan dar cifras distintas.
- Cristal, valores de `tokens.css`, claro y oscuro.

## Bloques
Construcción: Opus, esfuerzo medio. Una sesión.

1. **El seguro en la suma** · normal · la regla, con tests primero, y las cifras del resumen.
2. **La fila y el filtro** · normal · la fila «Seguro» en cada año, el filtro, la pantalla sin apuntes.
3. **Textos** · rutinario · una línea en `docs/novedades/0.9.0.md`, la entrega (`entrega.md`, añadiendo un apartado «Arreglo 1» corto, sin rehacerla) y `ESTADO.md`: quitar del «Del usuario» la pregunta de sumar el seguro a los gastos, que ya está contestada.

## Cómo se comprueba
- `npm run check` en verde, sin encadenarlo con nada detrás.
- Tests de la regla: sin seguro, periodo sin cuota, sin fecha de inicio, sin ninguna fecha, dos periodos el mismo año, periodo borrado, pago mensual, y un año con seguro y sin apuntes.
- En el emulador, con datos inventados: un vehículo con dos años de seguro y algún apunte. Las cifras del resumen cuadran con la suma de las filas, la fila abre el bloque «Seguro», y el vehículo sin apuntes enseña su seguro. Claro y oscuro.

## Ayudas externas
Ninguna.

## Trampas
- Los ficheros con datos de casa (`src/dev/inventario.seed.ts`, `entregas/*.zip`) no se abren. A los tests, datos inventados. Al revisor se le pasan ya excluidos.
- El repo es público: nada de casa.
- El AVD de siempre puede tenerlo otra sesión. Uno propio, creado y borrado en el momento, funciona.

## Del usuario
- Nada.
