# 0010 · Copia de seguridad en Google Drive

- **Estado:** Aceptada. Sustituye en parte a [0001](0001-app-android-local-sin-servidor.md): la app sigue sin servidor propio, pero puede conectarse a Google Drive.
- **Fecha:** 2026-10-29

## Contexto

Con los papeles de toda la familia dentro, perder el móvil sin copia no es asumible, y la copia manual en un `.zip` ([0004](0004-copia-de-seguridad-desde-la-v1.md)) depende de acordarse. El usuario tiene 5 TB de Google Drive.

## Decisión

La app hace una **copia automática en Google Drive** mediante la API de Drive, con el permiso `drive.file`: la app solo puede ver los archivos que ella misma crea, nunca el resto del Drive.

- **Espejo legible**: los documentos se guardan como archivos normales, con la misma estructura que las carpetas. Por ejemplo, `PersonalOS/Documentos/Sanidad · Nora/2026-03 Analítica.pdf`. Se pueden consultar desde el PC sin la app.
- **Copia completa**: además, los datos (JSON) y todos los adjuntos, para restaurar la app entera en otro móvil.
- **Incremental**: cada archivo se sube una vez y después solo se suben los cambios. Los borrados lógicos no borran nada en Drive.
- Se activa desde Ajustes, iniciando sesión con la cuenta de Google. Sin activarla, la app funciona igual que ahora. La exportación manual a `.zip` se mantiene.
- La APK de entrega gana el **permiso de internet** cuando llegue esta fase. Solo se usa para Drive y, si se activa, para Gemini.

## Alternativas valoradas

- **Exportar el `.zip` a una carpeta de Drive con el selector de archivos de Android**: no necesita cuenta de Google ni permisos de internet, pero es manual, sube todo cada vez y no deja los documentos legibles.
- **Copia automática de Android**: opaca, con poco espacio y sin control de qué se guarda. Está desactivada a propósito (`allowBackup=false`).
- **Servidor propio**: lo descarta [0001](0001-app-android-local-sin-servidor.md).

## Consecuencias

- Hay que crear un proyecto en Google Cloud con un cliente OAuth para Android, ligado al nombre del paquete y a la huella SHA-1 de la clave de firma. La APK de depuración lleva su propio cliente.
- El proyecto OAuth debe publicarse «en producción» (`drive.file` no exige verificación): en modo «prueba», el acceso caduca cada 7 días.
- ColorOS cierra las tareas en segundo plano: la copia se lanza al abrir la app y después de cada cambio, en vez de depender de una tarea programada.
- Queda preparado el terreno para la web del PC (una de las fases pendientes de la [visión](../VISION.md)), que podría leer de ese mismo Drive.
