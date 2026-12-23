# 0016 · Historial del vehículo y avisos locales

- **Estado:** Aceptada
- **Fecha:** 2026-12-03

## Contexto

En la entrevista previa a la publicación, el usuario dejó dicho que la ficha del vehículo debe ser completa: mantenimiento, kilómetros, averías, todo. Hasta ahora guardaba solo sus datos fijos y una única lectura de kilómetros que se pisaba con cada cambio, así que no había historia. Sobre los vencimientos, una pestaña propia le parecía excesiva, pero sí quiere avisos de lo que va a vencer: la línea de Inicio solo sirve si abre la app.

Querido: que cada vehículo tenga su historial, que los kilómetros se vean en el tiempo y que el móvil avise sin abrir la app y sin internet. Plan completo: encargo 003 (vehículos y avisos).

## Decisión

**Historial en el módulo Vehículos.**
- Tabla `veh_events` (migración 3 de Vehículos): vehículo, fecha, tipo, título, kilómetros, coste en céntimos, taller o sitio, notas, «lo siguiente» (fecha y/o kilómetros) y las columnas de la casa.
- Tipos de serie: revisión, cambio de aceite, neumáticos, frenos, batería, ITV pasada, avería, reparación, repostaje, lectura de kilómetros y otro. Una avería está abierta o resuelta (`resolved_on`).
- Los papeles de cada apunte (la factura del taller) son adjuntos del núcleo con dueño `vehicles:event:<id>`.

**Kilómetros en el tiempo, en el mismo historial.**
- Toda lectura es un apunte. `veh_details.odometer_km` y `odometer_date` siguen siendo «la última lectura» y se ponen al día solas con el apunte más reciente que traiga kilómetros; borrar ese apunte devuelve la anterior.
- La migración convierte la lectura que ya había en el primer apunte, con el mismo identificador que el vehículo, para que migrar una base y restaurar una copia antigua den lo mismo. No borra columnas.
- Una lectura con menos kilómetros que otra anterior se acepta, pero la app lo avisa al guardar.

**Copia.** La copia de Vehículos sube a la versión 2. Las copias anteriores (0.1 a 0.4) se convierten igual al importarlas (`afterRestore`).

**«Lo siguiente» entra en los vencimientos.**
- Por fecha, con la misma ventana de 90 días que la ITV y el seguro.
- Por kilómetros, cuando faltan 1.000 o menos respecto a la última lectura. Este vencimiento no tiene fecha (`UpcomingEntry.dueText`), no genera aviso del móvil y Inicio lo cuenta aparte («1 por kilómetros»).
- Un apunte posterior del mismo tipo sustituye al «siguiente» del anterior.
- Al apuntar «ITV pasada», la app propone la próxima ITV (turismos: cada 2 años hasta los 10 de antigüedad y después cada año; motos: cada 2 años), la enseña, la deja editar y la guarda en la ficha.

**Avisos locales.**
- Plugin `@capacitor/local-notifications`. Los avisos se programan en el propio móvil; la APK sigue sin permiso de internet.
- Servicio del núcleo (`src/core/reminders.ts`, `src/core/notifications.ts`, `src/core/ui/RemindersSync.tsx`) que se alimenta de lo que ya devuelve `upcoming` de cada módulo: el núcleo no depende de ninguno.
- Se reprograma todo (cancelar y volver a poner) al abrir la app, al volver a ella y tras cada cambio, así que repetirlo no duplica nada.
- A 30, 7 y 0 días (el usuario elige), a las 10:00. Si varias cosas vencen el mismo día, un solo aviso que las cuenta. Tocarlo abre la ficha, o «Lo que vence» si son varias.
- Alarmas no exactas: se quita `SCHEDULE_EXACT_ALARM` del manifiesto. Llegar a lo largo de la mañana es suficiente.
- **Apagados por defecto.** Ajustes › Avisos tiene un interruptor y la antelación. El permiso de Android se pide al encenderlos, nunca al abrir la app; si se niega, Ajustes lo explica y enseña cómo darlo. Debajo, una nota de qué mirar si no llegan (inicio automático y batería sin restricciones).
- Sobreviven al reinicio del móvil (el plugin los repone). En el navegador no hay avisos y Ajustes lo dice.

## Alternativas valoradas

- **Kilómetros en una tabla aparte del historial**: dos sitios para lo mismo.
- **Avisos desde un servidor o con mensajería de Google**: necesita internet y cuenta, y rompe el «nada sale del móvil».
- **Avisos encendidos por defecto**: el usuario pidió que la app no fuera invasiva.

## Consecuencias

- Cada vehículo tiene su historia y sus kilómetros en el tiempo, con la factura junto al apunte. Las columnas de la última lectura no cambian de significado, así que nada de lo anterior se rompe.
- Restaurar una copia antigua deja lo mismo que migrar la base; hacerlo dos veces no duplica apuntes.
- Los avisos dependen de lo que Android y ColorOS dejen hacer en segundo plano. La nota de Ajustes es la ayuda; el uso real en el móvil dirá si hace falta más.
- La tabla de apuntes está ligada al vehículo. Si algún día se quiere un historial para las cosas de casa, será otro encargo y otra tabla, sin tocar esta.
- Queda fuera, para después: publicar (encargo 004), la foto que propone la app al dar de alta y los aparatos de la red de casa, consumo y coste por kilómetro, gráficas de gasto, comparar vehículos, avisos por kilómetros estimados y sincronizar con el calendario del móvil.

## Añadido en el encargo 005

- Los avisos se apagan por vencimiento con «Ya no hace falta». Se guarda en el ajuste `dismissed_due`, por clave y fecha, así que una fecha nueva vuelve a avisar.
- Al encender los avisos sale un primer aviso con lo que ya está cerca.
- El aviso de hoy que se pierde con el móvil apagado sale al arrancar (`MissedReminderReceiver`).
- Cada «ITV pasada» recuerda la próxima que puso y la que había (migración 4 de Vehículos, versión 3 de su copia).

## Añadido en el encargo 007

- Ajustes › Avisos enseña el próximo aviso, calculado con las mismas cuentas con que se programan (`nextReminder`), y lanza uno de prueba por el mismo canal (`sendTestReminder`).
- Una ITV apuntada después, con fecha anterior a otra equivocada, pasa a contar al borrar o corregir la equivocada.
