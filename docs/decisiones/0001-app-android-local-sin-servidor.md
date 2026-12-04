# 0001 · App Android local, sin servidor

- **Estado:** Aceptada. Sustituida en parte por [0010](0010-copia-en-google-drive.md): la app puede conectarse a Google Drive para la copia; y por [0017](0017-publicar-en-trastea-labs.md): internet para el actualizador, que sustituye a instalar la APK a mano
- **Fecha:** 2026-10-04

## Contexto

PersonalOS se va a usar sobre todo desde el móvil: es donde estoy cuando tengo delante la factura, la etiqueta del electrodoméstico o el coche. A largo plazo también quiero consultarlo desde el PC. No tengo ningún equipo encendido 24/7 y, por ahora, no quiero mantener un servidor.

## Decisión

La primera versión es una **app Android (APK)** que guarda todos los datos **en el propio móvil** y funciona sin conexión. Se instala directamente, sin Play Store, y se actualiza instalando la APK nueva encima.

## Alternativas valoradas

- **Servidor en casa (mini PC, NAS o Raspberry Pi) con Tailscale**: permitiría ver los datos desde el móvil y desde el PC, pero obliga a tener y mantener un equipo. Se reconsiderará con la web.
- **Servidor alquilado (VPS)**: lo mismo, más una cuota mensual y los datos fuera de casa.
- **Servicio en la nube ya hecho (Supabase, Firebase)**: rápido de montar, pero dependes de un tercero para algo que debe ser mío.
- **Conectarlo a Claude por MCP desde el principio**: necesita un ordenador con el sistema en marcha. Queda para cuando haya IA.

## Consecuencias

- Es lo más simple y lo más privado. No hay costes ni cuentas de terceros.
- **Si se pierde el móvil, se pierden los datos**, salvo que haya copia. Por eso la copia de seguridad es obligatoria en la v1 (ver [0004](0004-copia-de-seguridad-desde-la-v1.md)).
- **La web para el PC no puede leer datos que solo están en el móvil.** Cuando llegue habrá que sincronizar. Los datos se preparan para ello desde el principio (ver [0003](0003-datos-en-sqlite-preparados-para-sincronizar.md)).
