# Licencias de terceros

Dosier es GPL-3.0 (ver [LICENSE](LICENSE)). Esto es lo que lleva dentro de otros y con qué licencia. Las versiones exactas están en `package-lock.json`, `android/variables.gradle` y `android/app/build.gradle`.

Cada licencia se ha comprobado en su fuente (encargo 004): la ficha del paquete en npm o en Maven y, si remitía a otro sitio, el repositorio del proyecto. Los textos que hay que acompañar van en el repo: los de las letras en `src/core/ui/fonts/` y los demás en `licencias/`.

## Librerías de la app (web y Capacitor)

| Nombre | Uso | Licencia | Compatible con GPL-3.0 |
|---|---|---|---|
| React y React DOM | interfaz | MIT | sí |
| React Router | navegación entre pantallas | MIT | sí |
| TanStack Query | leer y refrescar los datos en pantalla | MIT | sí |
| Capacitor (core, android, app, camera, filesystem, haptics, local-notifications, share) | puente entre la web y Android | MIT | sí |
| @capacitor-community/sqlite | base de datos en el móvil | MIT | sí |
| @capacitor-community/file-opener | abrir un archivo con otra app | MIT | sí |
| @capawesome/capacitor-file-picker | elegir archivos del móvil | MIT | sí |
| sql.js (con SQLite) | base de datos en el navegador y en los tests | MIT (SQLite es de dominio público) | sí |
| fflate | crear y leer la copia de seguridad `.zip` | MIT | sí |
| three.js | la maqueta en 3D de la casa | MIT, © 2010-2026 three.js authors ([texto](licencias/three.LICENSE.txt), de [mrdoob/three.js](https://github.com/mrdoob/three.js)) | sí |

## Librerías de Android (Gradle)

| Nombre | Uso | Licencia | Compatible con GPL-3.0 |
|---|---|---|---|
| AndroidX (appcompat, activity, core, coordinatorlayout, core-splashscreen, fragment, webkit, exifinterface, room, sqlite, security-crypto, biometric, camera) | base de la app en Android | Apache-2.0 | sí |
| Material Components para Android | piezas de la cámara | Apache-2.0 | sí |
| Kotlin (stdlib y coroutines) y Gson | los usa el plugin de la cámara | Apache-2.0 | sí |
| ion-android-camera (Ionic) | la cámara de Capacitor | MIT ([ionic-team/ion-android-camera](https://github.com/ionic-team/ion-android-camera)) | sí |
| Apache Cordova (framework) | compatibilidad de Capacitor con plugins de Cordova | Apache-2.0 | sí |
| SQLCipher para Android (Zetetic, edición comunitaria) | lo trae la librería de base de datos | BSD-3-Clause, © Zetetic LLC ([texto](licencias/sqlcipher-android.LICENSE.txt), de [sqlcipher/sqlcipher-android](https://github.com/sqlcipher/sqlcipher-android)) | sí |
| Escáner de documentos de ML Kit (`play-services-mlkit-document-scanner`) y lo que trae de los servicios de Google Play (`play-services-base`, `-basement`, `-tasks`, `com.google.mlkit:common`) | escanear papeles con la cámara | [Términos del servicio de ML Kit](https://developers.google.com/ml-kit/terms) (los que declara su ficha en el Maven de Google); no es de código abierto | sí, con el [permiso adicional](PERMISO-ADICIONAL.md) de la sección 7 de la GPL-3.0 que da Dosier para enlazarla; la web no la lleva |
| Google Datatransport y Firebase Components | los trae ML Kit (el envío de estadísticas se quita en la APK que se publica, ver [PRIVACY.md](PRIVACY.md)) | Apache-2.0 | sí |
| Plugin de Gradle para Android y plugin de Google Services | solo al compilar, no van dentro de la app | Apache-2.0 | sí |
| JUnit | solo en los tests, no va dentro de la app | EPL-1.0 | sí, no se distribuye |

## Letras e iconos

| Nombre | Uso | Licencia | Compatible con GPL-3.0 |
|---|---|---|---|
| Google Sans Flex | letra de toda la interfaz | SIL OFL 1.1 (copia en `src/core/ui/fonts/google-sans-flex.LICENSE.txt`) | sí, como fuente aparte con su licencia |
| Material Symbols Rounded | iconos de la interfaz, recortados a los que usa la app | Apache-2.0 (copia en `src/core/ui/fonts/material-symbols-rounded.LICENSE.txt`) | sí |

Google Sans Flex se distribuye con su propia licencia y no se vende por separado. No se usa su nombre reservado para una versión modificada.

## Dibujos

| Nombre | Uso | Licencia | Compatible con GPL-3.0 |
|---|---|---|---|
| Icono de la app (`public/icon.svg`, `scripts/icon/`, `android/app/src/main/res/mipmap-*`) | icono | del proyecto; no entra en la licencia (ver [README](README.md)) | no aplica |
| Pantalla de arranque (`android/app/src/main/res/drawable*/splash.png`) | la imagen de serie de Capacitor | MIT, con Capacitor | sí |
| Capturas de diseño (`docs/diseno/`) | historia de la 0.1, con datos inventados | del proyecto, GPL-3.0 | sí |
