# 0020 · El seguro, año a año

- **Estado:** Aceptada
- **Fecha:** 2026-12-23

## Contexto

Del seguro de un vehículo solo se guardaba una fecha, `insurance_until`, que se pisaba en cada renovación. Se quería tener en la ficha lo que se paga cada año y el papel de cada renovación.

## Decisión

**Una fila por periodo.** Tabla `veh_insurance_terms` en Vehículos (migración 5, versión 4 de su copia), con aseguradora, póliza, cobertura, franquicia, asistencia, cuota, cada cuánto se paga, desde, hasta y notas. Todo es opcional, aunque hay que poner al menos un dato. Al renovar, la fecha de fin es obligatoria.

**Manda el que acaba más tarde.** Ese es el vigente, y `veh_details.insurance_until` lo sigue. La escribe un solo punto, `syncInsurance`, al apuntar, corregir, borrar o deshacer.

**La cuota se guarda por pago**, con su periodicidad (sin indicarla, la cuota es la del año). Entre años se compara siempre lo del año.

**La fecha que ya había pasa a ser un periodo** que toma el id del vehículo. Así migrar la base y traer una copia antigua dan lo mismo, y repetirlo no duplica.

**El papel es un documento de tipo «Seguro»**, enlazado al vehículo y al periodo (`vehicles:insurance:<id>`) por la capa de papeles del núcleo, ampliada con `create`. Vehículos no lee tablas de Documentos. El papel que se añade ahí va sin fecha de caducidad, para que lo mismo no venza dos veces. El periodo y su papel se guardan juntos o no se guarda ninguno. Borrar un periodo no borra su papel.

## Alternativas valoradas

- **Más columnas en `veh_details`**: se pierde el año anterior.
- **Un tipo «Seguro» en el historial (`veh_events`)**: un apunte no tiene periodo, cuota ni cobertura, y cambiaría los gastos del año.
- **El papel como adjunto del periodo**: no saldría en Documentos.

## Consecuencias

- Inicio, los avisos y el listado no cambian de fuente, porque siguen leyendo `insurance_until`.
- Una copia hecha con esta versión no entra en una app anterior.
- El seguro suma en los gastos por año del historial desde el arreglo 1 del encargo 007. Lo que sale al año cuenta entero en el año en que empieza el periodo o, sin esa fecha, un año antes de que acabe. No es un apunte: la suma está en `yearCosts.ts` y lee los periodos.
- Los seguros que no son de un vehículo siguen como papeles en Documentos.
