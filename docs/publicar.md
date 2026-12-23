# Publicar Dosier

Dosier es una app de Trastea Labs con el código abierto en GitHub (`TrasteaLabs/dosier`, licencia GPL-3.0). Este documento cuenta qué va al repositorio público y cómo salen las versiones. La decisión de fondo: [0017](decisiones/0017-publicar-en-trastea-labs.md).

## Qué va al repositorio público

Todo lo que está en git, menos lo de casa:

- **Nada de casa** en el código ni en los textos: nombres reales, rutas del PC, correos personales, el móvil o los vehículos de quien mantiene la app, ni el identificador de la app de antes (salvo en la [0017](decisiones/0017-publicar-en-trastea-labs.md), que cuenta la mudanza). Lo vigila `src/casaFuera.test.ts`, que está en el `check`: recorre todo el árbol de git y caza los nombres por su huella (`src/test/casa.ts`), sin escribirlos.
- **Lo que es solo de casa** va en `CLAUDE.local.md`, fuera de git.
- **Los datos de prueba** son inventados. Los datos reales (copias de seguridad, semillas de desarrollo con el inventario de casa) no se suben nunca: `.gitignore` deja fuera `entregas/` y `src/dev/*.seed.ts`, salvo los generadores de datos inventados. La única copia del repo, `src/core/fixtures/copia-0.5.0.zip`, es de ejemplo.
- **Claves y secretos**, nunca. La firma de las versiones vive fuera del repo; en GitHub, en los secretos del repositorio. En el repo solo está su huella pública, `firma.sha256`.
- **Los encargos 001 a 004** (`docs/encargos/`) cuentan cómo se usa la app en casa y no van al repo público: el corte los dejó fuera y no están en este repo ni en su historial. Desde la publicación, los encargos nuevos se escriben en el repo público y el cazador los mira como todo lo demás (solo se salta esos cuatro).

### Imágenes revisadas

El cazador no lee imágenes: se miran a ojo. Revisadas el 04/12/2026, sin nada de casa:

| Imagen | Qué es |
|---|---|
| `android/app/src/main/res/mipmap-*/ic_launcher*.png` | Icono de la app (el archivador), generado por `npm run build:icon`. |
| `android/app/src/main/res/drawable*/splash.png` | Pantalla de arranque de serie de Capacitor (una cruz azul sobre blanco). |
| `public/icon.svg` | Icono de la web y favicon, del mismo dibujo. |
| `docs/diseno/A-calma.png`, `B-material.png`, `C-bento.png` | Las tres direcciones de diseño probadas en la 0.1 ([0008](decisiones/0008-diseno-material-3.md)), con datos inventados. Llevan el nombre antiguo de la app, como historia. |
| `docs/encargos/008-el-plano/*.jpg` | Capturas del plano, con la casa inventada del ejemplo. Miradas el 23/12/2026. |

Una imagen nueva se mira antes de subirla y se añade a esta tabla.

## Cómo salen las versiones

- La versión sale de `package.json` (`versionName` y `versionCode`).
- **Beta**: en cada cambio a `main`, si el `check` pasa, se publica una beta (`X.Y.Z-beta.N`) en GitHub Releases.
- **Novedades**: lo que la app enseña de cada versión sale de `docs/novedades/X.Y.Z.md`, escrito para quien la usa y en texto plano (la app no interpreta Markdown). La beta y la estable de una versión enseñan lo mismo. Sin ese fichero, el `check` no pasa.
- **Estable**: a mano, cuando quien mantiene la app la da por buena.
- Cada APK se llama `dosier-X.Y.Z-beta.N.apk`, también en la estable, que publica ese mismo fichero de la beta sin volver a compilarlo; la release publica su SHA-256. El actualizador de la app solo instala una APK con esa huella y firmada con la clave de `firma.sha256`.
- Los flujos de GitHub y las herramientas (`tools/publicar.sh`, `tools/subir-secretos.ps1`) se describen en el apartado siguiente.

## Flujos y herramientas

Los flujos están en `.github/workflows/`, activos desde que se abrió el repositorio público.

- **`check`**: en cada push y pull request. Pasa `npm run check` y compila Android con sus tests de Java. No usa secretos y solo lee, así que corre igual para un fork.
- **`beta`**: en cada cambio de la app que llega a `main`. Pasa el `check`, compila la release firmada (`-PdosierBeta=N`, con N el número de commits), comprueba que la firma es la de `firma.sha256` y publica una «prerelease» con `dosier-X.Y.Z-beta.N.apk`. Si `firma.sha256` no tiene huella, falla con un mensaje claro y no publica nada. Secretos que pide: `RELEASE_KEYSTORE_BASE64`, `RELEASE_KEYSTORE_PASSWORD`, `RELEASE_KEY_ALIAS` y `RELEASE_KEY_PASSWORD`; solo los ve este flujo, y solo en `main`.
- **`estable`**: al subir una etiqueta `vX.Y.Z`. No compila nada: busca la beta de ese mismo commit y publica ese mismo APK como release normal, comprobando que el fichero es idéntico. Lo sube también como `dosier.apk`, el nombre fijo que baja «Descargar» en trastealabs.com (`releases/latest/download/dosier.apk`); el actualizador de la app no mira esa copia. No pide secretos.
- **`descarga`**: pone `dosier.apk` en la última estable si falta. Corre solo al acabar `estable`, y se puede lanzar a mano. No pide secretos.

Herramientas, para quien mantiene la app y en su PC:

- **`tools/publicar.sh estable`**: pone y sube la etiqueta `vX.Y.Z` en el commit de la última beta de esa versión (lo que dispara `estable`). Se niega si la versión ya tiene estable, si no hay beta o si `main` tiene cambios de la app posteriores a la beta.
- **`tools/subir-secretos.ps1`**: sube a GitHub los cuatro secretos de arriba, leyendo la clave de `~/.dosier/` según `~/.gradle/gradle.properties` (propiedades `DOSIER_*`), y crea el repositorio si no existe. Se ejecuta una vez, el día de abrir.

El día de abrir se subieron los secretos, se escribió la huella en `firma.sha256` y se activaron los flujos.
