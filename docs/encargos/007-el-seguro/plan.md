# 007 · El seguro

Aprobado: 2026-12-23 · Uso semanal al empezar: 35 %

## Qué se quiere y por qué
Hoy un vehículo solo guarda la fecha «Seguro hasta». Quien usa la app quiere tener en la ficha del vehículo un apartado con lo que paga de seguro y poder subir ahí la renovación de cada año, sin ir a buscarla a otro sitio.

Al terminar, la ficha de un vehículo tiene un bloque «Seguro» con la aseguradora, el número de póliza, la cobertura, la cuota, cada cuánto se paga, hasta cuándo está cubierto y el teléfono de asistencia. Un botón «Renovar» pide la fecha nueva, la cuota nueva y el papel de la renovación. Cada renovación queda guardada, así que se ve lo que se pagaba cada año y cuánto ha subido.

De paso entran tres cosas pequeñas que estaban apuntadas: ver en Ajustes › Avisos cuál es el próximo aviso y lanzar uno de prueba, pasar de una avería resuelta a apuntar su reparación, y unos retoques menores que dejaron las entregas 005 y 006.

Versión: 0.9.0.

## Qué no entra
- Seguros que no son de un vehículo (casa, salud, vida). Siguen como papeles de tipo «Seguro» en Documentos.
- Partes de accidente, siniestros o comparar aseguradoras.
- Sumar el seguro a los gastos por año del historial del vehículo. Se propone en la entrega si encaja, no se hace.
- Nombres legibles dentro del `.zip` de la copia, «Deshacer» desde la persona y los dos Esc con hojas apiladas. Siguen apuntados.
- Los avisos de seguridad de dependencias de desarrollo.
- IA, Drive y todo lo que use internet.

## Cómo se hace

### Cómo está hoy (comprobado el 23/12/2026)
- El único dato del seguro es `veh_details.insurance_until` (`src/modules/vehicles/repo.ts:27`). Se edita en la hoja `insurance` de `VehicleDetailScreen.tsx` (hacia `:461`), con el atajo «Un año más», y se enseña como fecha clave «Seguro hasta» (`:285`), en el listado (`VehiclesScreen.tsx:98`) y en Inicio (`module.tsx:219-227`, con la acción «Poner la fecha nueva», `?dato=insurance`).
- Vehículos lleva 4 migraciones y la versión 3 de su copia (`VEHICLES_BACKUP_VERSION`, `repo.ts:79`). No define `upgrade`, solo `afterVehiclesRestore`.
- Los apuntes del historial (`veh_events`, `events.ts`) no tienen tipo de seguro.
- Los papeles de un vehículo son documentos del módulo Documentos enlazados a su ficha por `core_links`. Existe el tipo de serie «Seguro» (`code: 'insurance'`, `src/modules/documents/builtinTypes.ts:12`). Vehículos no lee tablas de Documentos, pasa por la capa de papeles (`PapersSection`, `src/core/ui/AttachmentsSection.tsx`; `linkedTo` y `link` en `src/modules/documents/module.tsx:127-141`).

### El seguro, año a año
Una tabla nueva del módulo, en la migración 5, con una fila por periodo asegurado. Propuesta de nombre y columnas, en inglés como el resto:

`veh_insurance_terms`: `id`, `item_id`, `insurer`, `policy_number`, `coverage` (código: terceros, terceros ampliado, todo riesgo, otra), `excess_cents` (franquicia), `assistance_phone`, `premium_cents`, `payment_frequency` (anual, semestral, trimestral, mensual), `starts_on`, `ends_on`, `notes`, y `created_at`, `updated_at`, `deleted_at`.

- **Todo es opcional.** Guardar tiene que costar poco: vale un periodo que solo tenga la fecha de fin.
- **El seguro vigente** es el periodo con el `ends_on` más tardío que no esté borrado. `veh_details.insurance_until` se queda y sigue a ese periodo, igual que `next_itv` sigue a los apuntes de ITV (`itvFromEvents` y `setNextItv` en `events.ts`). Así Inicio, los avisos y el listado no cambian. Al borrar o corregir un periodo se recalcula.
- **Lo que ya había.** La migración crea un periodo por cada vehículo que tenga `insurance_until`, con solo esa fecha. Una copia anterior a la versión 4 hace lo mismo al entrar, en `afterVehiclesRestore`, y tiene que poder repetirse sin duplicar. Si en «Datos propios» hay un número de póliza escrito a mano, no se toca ni se mueve.
- **La cuota** se guarda como importe de cada pago, más cada cuánto se paga. La ficha enseña lo que sale al año (cuota por número de pagos). Al comparar años se compara siempre lo del año.
- **«Renovar»** abre una hoja con los datos del periodo vigente ya puestos (aseguradora, póliza, cobertura, teléfono, periodicidad), la fecha de fin un año después y la cuota vacía, con la anterior a la vista. Ofrece añadir el papel en el mismo paso. Guarda un periodo nuevo y no toca el anterior.
- **El papel** se guarda en Documentos como tipo «Seguro», enlazado al vehículo, para que salga también en «Papeles» y en el buscador. Para saber de qué renovación es cada papel, lo natural es un segundo enlace al periodo (`vehicles:insurance:<id>`) por la capa de papeles. Sin comprobar que esa capa admita hoy otro tipo de entidad del mismo módulo: quien construye lo mira y elige, sin que Vehículos lea tablas de Documentos, y lo deja en la decisión 0020.
- **Borrar** un periodo es borrado lógico, con «Deshacer» como en el resto. Su papel no se borra.

### La ficha
- El bloque «Seguro» va tras «Lo siguiente» y antes del cuentakilómetros. Sin datos no se pinta, y «Añadir dato» ofrece «Seguro» como hoy.
- Con datos enseña aseguradora, cobertura, lo que sale al año (y la cuota de cada pago si no es anual), «hasta» con el tono de aviso de siempre, la póliza con copiar, el teléfono de asistencia que llama con un toque, el papel de este periodo y «Renovar».
- «Años anteriores» se abre dentro del bloque: una línea por periodo con su año, lo que costó, la diferencia con el anterior y su papel.
- La fecha clave «Seguro hasta» de la cabecera se quita si el bloque ya la enseña, para no repetirla. «Próxima ITV» se queda.
- La acción de Inicio «Poner la fecha nueva» del seguro pasa a abrir «Renovar».
- El buscador encuentra el vehículo por aseguradora y por número de póliza, con y sin signos, como ya hace con matrículas.
- Diseño: Cristal, según `DESIGN.md`. Valores solo de `tokens.css`. Claro y oscuro. Los estados nuevos van a la demo de `/demo`.

### Avisos a la vista
En Ajustes › Avisos (`src/app/screens/RemindersSettingsScreen.tsx`): con los avisos encendidos, una línea que dice cuál es el próximo y cuándo llega («ITV del coche, el 12 de enero a las 9:00») o que no hay ninguno, y un botón «Enviar un aviso de prueba» que lanza uno al momento. Sirve para saber si el móvil los deja pasar. Decisión de referencia: [0016](../../decisiones/0016-historial-y-avisos-locales.md).

### De avería a reparación
En la pantalla de un apunte de avería ya resuelta (`EventScreen.tsx`), una acción «Apuntar la reparación» que abre la hoja de apunte con el tipo reparación, el título de la avería, la fecha en que se resolvió y los kilómetros ya puestos. No hace falta columna nueva: no se guarda relación entre los dos apuntes.

### Retoques menores
Vienen de las entregas 005 y 006. Las causas no están comprobadas.
- Con la letra al 200 %, «Documentos» se recorta en la barra de abajo.
- El menú de compartir de Android ofrece Dosier dos veces. Sospecha: dos filtros de intención, uno para un archivo y otro para varios.
- Si se apunta una ITV con el día equivocado, luego otra con el bueno (anterior) y se borra la primera, la próxima ITV vuelve a la de antes de las dos. Test primero.
- «Apuntado: itv pasada» sale en minúsculas.
- «Documento» se parte a 320 px de ancho en «Añadir».
- La decisión 0010 habla de una «fase 5» que ya no existe, y el comentario de `src/app/modules.ts:32` dice que la copia de Vehículos va por la 2.

## Bloques
Construcción: Opus, esfuerzo alto (hay migración, copia de seguridad y fallos en código existente). Una sesión.

1. **Datos del seguro** · normal · tabla y migración 5, periodos, el vigente y `insurance_until` al día, versión 4 de la copia con las antiguas entrando bien. Tests primero.
2. **Bloque «Seguro» y «Renovar»** · normal · la ficha, la hoja de editar, renovar con su papel, «Años anteriores», borrar con «Deshacer», y los estados en la demo.
3. **El seguro en el resto** · normal · Inicio abre «Renovar», el listado y los avisos siguen bien, y el buscador encuentra por aseguradora y póliza.
4. **Avisos a la vista** · normal · el próximo aviso y el de prueba.
5. **De avería a reparación** · normal · la acción y la hoja ya rellena.
6. **Retoques con fallo** · normal · la letra grande, Dosier dos veces al compartir y la ITV borrada.
7. **Textos y documentos** · rutinario · las minúsculas, el corte a 320 px, la decisión 0010, el comentario desfasado, `docs/novedades/0.9.0.md`, la versión en `package.json`, la fila 9 de `docs/VISION.md` (las fases de después se renumeran) y la decisión 0020 con la [plantilla](../../decisiones/plantilla.md). Patrón de las novedades: `docs/novedades/0.8.0.md`.

## Cómo se comprueba
- `npm run check` en verde.
- Tests nuevos:
  - Migración 5 sobre una base de la 0.8.0 con y sin `insurance_until`. Nada se pierde y no se duplica al repetir.
  - Copias de la 0.1 a la 0.8 que entran y acaban con su periodo. `src/app/mudanza.test.ts` sigue en verde sin tocarlo.
  - El vigente y `insurance_until` con los casos límite: ningún periodo, uno sin fecha, dos con la misma fecha, borrar el vigente, corregir una fecha hacia atrás, deshacer un borrado.
  - Lo que sale al año con cada periodicidad, y la diferencia entre años con cuota vacía en uno de ellos.
  - El buscador por aseguradora y póliza.
  - El próximo aviso: ninguno, uno, varios el mismo día, avisos apagados.
  - El fallo de las dos ITV.
- En el emulador, con la APK de pruebas y datos inventados: dar de alta el seguro de un vehículo, renovarlo con un papel, ver el papel en el bloque, en «Papeles» y en Documentos, abrir «Años anteriores», borrar y deshacer, hacer una copia y traerla en limpio, el aviso de prueba, la avería a reparación y el menú de compartir con Dosier una sola vez. Claro y oscuro, y letra al 200 % en la barra de abajo y en el bloque nuevo.
- Instalar la 0.9.0 de pruebas encima de una 0.8.0 con un vehículo que ya tiene «Seguro hasta», y ver que el bloque sale con su fecha.

## Ayudas externas
Ninguna.

## Trampas
- **Dos sitios para una fecha.** `insurance_until` y el `ends_on` del vigente tienen que ir siempre juntos. Un solo punto del código escribe `insurance_until`, y la hoja antigua de la fecha desaparece o pasa por él.
- **Las copias.** El formato `personalos-backup` no cambia de nombre. Sube solo la versión del módulo Vehículos. Una copia nueva no entra en una app vieja, y eso ya lo dice `src/core/backup.ts:230`.
- **El papel y el módulo ajeno.** Vehículos no lee tablas de Documentos. Si la capa de papeles no da para enlazar con el periodo, se amplía la capa en el núcleo, no se salta.
- **Datos reales.** Los ficheros con datos de casa (`src/dev/inventario.seed.ts`, `entregas/*.zip`) no se abren. A los tests, aseguradoras, pólizas e importes inventados. Al revisor se le pasan ya excluidos.
- **Lo de casa, fuera.** El repo es público. `src/casaFuera.test.ts` lo vigila.
- **El emulador.** El AVD de siempre puede tenerlo otra sesión. Un AVD propio, creado y borrado en el momento, funcionó en la 006. Con el PC sin memoria, el `check` da rojos falsos («no existe» un fichero que sí está): se repite a solas.
- **Los avisos y el escáner** no se prueban del todo en el emulador. Lo que no se vio va en la entrega como «solo en tests».
- **Etiqueta de vuelta atrás** `antes-007` antes de empezar.

## Del usuario
- Nada antes de empezar.
- Después de la entrega, en su móvil: dar de alta el seguro de un vehículo con su renovación y probar el aviso de prueba.
