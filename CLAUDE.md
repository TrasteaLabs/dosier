# Dosier: instrucciones para Claude

Un archivador digital de todo lo que te rodea y tiene algún papel o dato que conviene guardar (la casa, los vehículos, los papeles de cada persona): centralizado, ordenado y a mano. Es una app de Trastea Labs (antes se llamó PersonalOS) y su repositorio es público: nada de casa (nombres reales, rutas del PC, el móvil de quien la mantiene, sellos) en el código ni en los textos. Lo vigila `src/casaFuera.test.ts`. Lo que es solo de la casa de quien la mantiene está en `CLAUDE.local.md`, fuera de git.

## Antes de nada, leer

- [docs/VISION.md](docs/VISION.md): hacia dónde va el proyecto y qué está aparcado.
- [ESTADO.md](ESTADO.md) y el plan del encargo en curso, en `docs/encargos/`. Lo ya entregado: [docs/MVP.md](docs/MVP.md) (0.1) y [docs/V02-DOCUMENTOS.md](docs/V02-DOCUMENTOS.md) (0.2, superado en lo de carpetas y bandeja).
- [docs/decisiones/](docs/decisiones/): decisiones tomadas y su porqué.
- [docs/publicar.md](docs/publicar.md): qué va al repositorio público y cómo salen las versiones.

## Reglas del proyecto

- **No ampliar el alcance por iniciativa propia.** Lo que no está en la versión en curso se propone y se pregunta antes de hacerlo. Las ideas aparcadas (pelis y series, videojuegos, decisiones) no se tocan sin pedirlo.
- **Qué entra en el inventario lo decide el usuario.** No proponer criterios de relevancia.
- **Toda decisión de arquitectura relevante se registra** en `docs/decisiones/` con la [plantilla](docs/decisiones/plantilla.md). Si cambia una decisión, se crea una nueva y la antigua se marca como sustituida.
- **Los documentos se mantienen al día**: si cambia el alcance, se actualiza el documento de la versión en curso o `VISION.md` en el mismo cambio.
- **Los datos del usuario son sagrados**:
  - nada de borrados físicos (se usa borrado lógico);
  - cada cambio de estructura va en una migración;
  - la importación de copias antiguas debe seguir funcionando (el formato `personalos-backup` no cambia de nombre; `src/app/mudanza.test.ts` trae una copia de la 0.5.0).
- **Nada sale del móvil** sin que el usuario lo pida explícitamente: sin analítica ni telemetría. Internet solo para la copia en Google Drive ([0010](docs/decisiones/0010-copia-en-google-drive.md)) y la IA con Gemini ([0011](docs/decisiones/0011-ia-con-gemini.md)), y solo cuando el usuario lo active. Hoy el único uso de internet es el actualizador ([0017](docs/decisiones/0017-publicar-en-trastea-labs.md)), que solo pregunta a GitHub por versiones nuevas al abrir Ajustes o con «Buscar ahora».
- **Claves y secretos** (firma, Gemini, Google) nunca en el repositorio ni en el código: en el móvil, en almacenamiento seguro; en el PC, fuera del repo; en GitHub, en los secretos del repositorio.

## Convenciones

- **Idioma**:
  - interfaz, documentación, mensajes de commit y comunicación con el usuario, en **español**;
  - código (identificadores, nombres de tablas y columnas), en **inglés**;
  - comentarios del código, en español y solo cuando aporten.
- **Stack** (ver [0002](docs/decisiones/0002-capacitor-y-web.md) y [0003](docs/decisiones/0003-datos-en-sqlite-preparados-para-sincronizar.md)): TypeScript + React + Vite, empaquetado con Capacitor para Android, y SQLite en el dispositivo.
- **Arquitectura** (ver [0007](docs/decisiones/0007-app-contenedor-de-modulos.md)): un núcleo común (adjuntos, enlaces, buscador, copia de seguridad, ajustes, actualizador) y módulos independientes, cada uno en su carpeta con sus tablas y pantallas. El núcleo no debe depender de ningún módulo, y los módulos no leen las tablas de otros: se relacionan mediante enlaces.
- **Diseño**: Cristal, el lenguaje de la casa, según [DESIGN.md](DESIGN.md) y la [0014](docs/decisiones/0014-diseno-cristal.md). Todos los valores salen de `src/core/ui/tokens.css`; nada de valores sueltos en ninguna hoja (lo vigila `design.rules.test.ts`). Cada módulo tiene su hoja de estilo junto a sus pantallas. Claro y oscuro siempre.
- **Datos**: UUID como identificador; `created_at`, `updated_at` y `deleted_at` en todas las tablas. El acceso a la base de datos pasa por una capa propia, para poder cambiar de almacenamiento en la web.
- **Móvil de destino**: Android 15 o superior, con la APK instalada directamente desde GitHub, sin Play Store.

## Cómo trabajar aquí

- Se trabaja con Becario: `/becario:encargo` para lo que tenga tamaño (plan en `docs/encargos/<NNN>/plan.md`, construcción sola hasta `main`, `entrega.md` al final) y retoques directos para lo pequeño. El reparto de modelos es el de Becario.
- Comprobación única: `npm run check` (lint + tipos + tests). En verde antes de cada commit a `main`.
- Esfuerzo alto en migraciones, copia de seguridad, sincronización con Drive y fallos en código existente: son los cambios que pueden perder datos. Tests primero en esa lógica.
- Diseño: manda [DESIGN.md](DESIGN.md) (Cristal aplicado a esta app).
- Comunicación: trabaja en silencio y avisa solo si hay una decisión de quien mantiene la app, un bloqueo o riesgo de romper algo. Al terminar, resume en pocas líneas y en lenguaje llano, con la lista de ficheros tocados (media frase cada uno) y los commits. Quien la mantiene no es programador.
- Memoria: al terminar una tarea, reescribe [ESTADO.md](ESTADO.md) (sin nada de casa: eso va en `CLAUDE.local.md`). Léelo al empezar.
- Android: paquete `com.trastealabs.dosier`; la de pruebas, «Dosier (pruebas)», con `.debug`, se instala al lado. El emulador, el móvil de pruebas y lo que hay instalado en él, en `CLAUDE.local.md`.

## Cómo probar antes de entregar

Ninguna versión se publica sin haberla probado antes. Hay que hacerlo **gastando pocos tokens**: las capturas de pantalla son caras y se acumulan en el contexto.

1. **Tests automáticos** de la lógica (datos, migraciones, copia de seguridad). Es la primera línea de defensa.
2. **Comprobaciones en texto**: estructura de la página (`read_page`), errores de consola, `adb logcat` filtrado, y el contenido de la interfaz con `uiautomator dump`. Se prefieren siempre a una captura.
3. **Capturas solo en hitos**: al cerrar una funcionalidad o antes de entregar. Reducidas (unos 450 px de ancho) y solo de las pantallas afectadas. El emulador es obligatorio para lo nativo (SQLite, cámara, archivos, compartir, actualizador), pero se arranca cuando hace falta, no durante todo el desarrollo.
4. **Al usuario se le enseña una versión ya revisada**, no cada paso intermedio.

Detalles técnicos:
- El emulador no llega al servidor de Vite por `10.0.2.2` si el cortafuegos lo bloquea. Hay que usar `adb reverse tcp:5173 tcp:5173` y `http://localhost:5173`.
- Para que la app recargue en vivo, se configura `server.url` en Capacitor (solo en desarrollo, `CAP_DEV_SERVER=1`, nunca en la APK que se entrega), y Vite debe ignorar la carpeta `android/`.
- Demo de diseño en `/demo` (solo en desarrollo): piezas de Cristal, los estados de Ajustes › Actualizaciones, y el plano y la casa en 3D con casas inventadas (`/demo/plano`, `/demo/plano3d`).

## Compilar y firmar

- Web: `npm run dev` (navegador; usa sql.js + IndexedDB). Tests: `npm test`. Tipos: `npm run typecheck`.
- Plano de la casa: `npm run plano -- <fichero>` comprueba un fichero de plano con el mismo validador que la app.
- Iconos de la interfaz: se añaden en `src/core/ui/symbols/names.ts` y se regenera la fuente con `npm run build:fonts`. Icono de la app (capas de Android, PNG de respaldo y favicon): `npm run build:icon`, desde `scripts/icon/glyph.mjs`.
- APK: `npx vite build && npx cap sync android`, luego en `android/`: `gradlew assembleRelease` (entrega) o `assembleDebug` (pruebas, «Dosier (pruebas)», paquete `com.trastealabs.dosier.debug`; WebView depurable).
- La versión sale de `package.json` (versionName y versionCode); las betas, con `-PdosierBeta=N`.
- **Firma**: la de las versiones publicadas, en `~/.dosier/` y sus datos en `~/.gradle/gradle.properties` (`DOSIER_*`); en GitHub, en los secretos del repositorio. Nunca en el repo. Sin ellos, la release sale sin firmar. Su huella pública, en `firma.sha256`.
- Versiones publicadas: flujos `check`, `beta` (en cada cambio a `main`), `estable` (a mano) y `descarga` (la copia `dosier.apk` del botón de la web), en `.github/workflows/`; y `tools/publicar.sh`. Ver [docs/publicar.md](docs/publicar.md).
- La APK de entrega no tiene copia automática de Android (`allowBackup=false`); internet, solo para el actualizador, y sin las estadísticas de ML Kit (`android/app/src/release/AndroidManifest.xml`).
- Plugins propios en `android/app/src/main/java/com/trastealabs/dosier/`: `ShareTarget` (recibir archivos desde «Compartir»), `DocumentScanner` (escáner de ML Kit), `Updater` (el actualizador), `PdfThumb` (la primera página de un PDF, en pequeño) y `BackupFile` («Guardar como» de la copia y del plano, y leer el archivo elegido por trozos).
- Pruebas en emulador sin capturas: con la APK de depuración, ejecutar JS en el WebView por DevTools (`adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>`) y usar `uiautomator dump` para apps nativas (Archivos, cámara).
