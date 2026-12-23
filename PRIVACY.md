# Privacidad de Dosier

Última actualización: 23 de diciembre de 2026.

Dosier es una app para guardar las cosas de casa, los vehículos y los papeles de cada persona. La hace Trastea Labs, sin anuncios ni nada que pagar.

**Trastea Labs no recoge nada.** Dosier no tiene cuentas, ni analíticas, ni anuncios, ni rastreo. El estudio no tiene ningún servidor al que la app envíe datos tuyos.

## Qué se guarda y dónde

Todo lo que guardas (cosas, vehículos, documentos, fotos, archivos, personas y ajustes) se queda en tu móvil, en una base de datos de la propia app (en la versión web, en el almacenamiento de ese navegador). Android no hace copia de la app en la nube por su cuenta: la copia la decides tú.

El plano de la casa y sus medidas también se guardan en el móvil. El plano dice cómo es la casa y dónde está cada cosa, y puede decir también qué muebles y cosas hay y en qué sitio.

## Qué sale del móvil, cuándo y a dónde

- **Versiones nuevas (solo en Android):** al abrir Ajustes, como mucho una vez por hora, y cuando tocas «Buscar ahora», la app pide a la API pública de GitHub la lista de versiones de Dosier. No envía nada de lo que guardas. GitHub ve la dirección IP de la conexión, como cualquier web, y que se pide ese listado. También hay conexión con GitHub cuando tú pides instalar una versión y se baja el fichero. La app no busca nada en segundo plano.
- **Copia de seguridad (cuando la haces):** un archivo `.zip` con todo lo que guardas, el plano incluido, que se queda donde tú elijas o se comparte con la app que tú elijas. No va cifrado: guárdalo en un sitio de confianza. Si una copia con muebles en el plano se trae a una versión anterior a la 0.12, entra sin los muebles ni las cosas del plano.
- **Fichero del plano (cuando lo guardas):** solo si tocas «Guardar en un fichero» en el plano. Lleva las estancias con sus nombres y medidas, y también los muebles y las cosas puestas, con sus nombres. Queda donde tú elijas. Tampoco va cifrado.
- **Hacer el plano con inteligencia artificial:** la [receta](docs/plano/) ocurre fuera de la app, en tu ordenador. Lo que le des a esa herramienta (medidas, un plano, fotos o un vídeo) sigue las normas de ella, no las de Dosier.
- **Compartir:** solo si tocas «Compartir» en un documento o un archivo. Sale tal cual a la app que elijas.

Fuera de lo anterior, la app no se conecta a nada.

## El escáner de documentos

El escáner es el de Google (ML Kit), que pone en el móvil Google Play Services la primera vez que se usa. Las fotos y el PDF se hacen y se quedan en el móvil: ML Kit no envía las imágenes a Google. La biblioteca de ML Kit trae un envío de estadísticas de uso a Google; la versión que se publica de Dosier se lo quita, junto con el permiso de ver el estado de la red. Lo que hagan por su cuenta los servicios de Google Play del móvil depende de Google y de sus condiciones, no de Dosier.

## Permisos de Android

- **Internet:** solo para buscar versiones nuevas de Dosier en GitHub y bajarlas cuando tú lo pides.
- **Instalar paquetes:** instalar la versión nueva de Dosier cuando tú lo pides. Android pide además permitir «instalar apps desconocidas» para Dosier.
- **Notificaciones:** los avisos de lo que vence, solo si los enciendes en Ajustes › Avisos.
- **Recibir el aviso de arranque del móvil y mantenerlo despierto un momento:** volver a programar esos avisos tras reiniciar y que lleguen.
- **Vibración:** un toque corto al guardar.
- **Huella o desbloqueo del móvil:** los declara la librería de la base de datos; Dosier no los usa.

La cámara y los archivos se usan con las pantallas del propio Android, sin permiso aparte: Dosier solo recibe la foto o el archivo que eliges.

## Cómo borrarlo

Ajustes de Android › Apps › Dosier › Almacenamiento › Borrar datos, o desinstalar la app. En la versión web, borrar los datos de esa dirección en el navegador. Las copias de seguridad que hayas exportado son archivos tuyos: se borran donde las guardaste.

## Contacto

Preguntas o dudas sobre privacidad: abre un issue en https://github.com/TrasteaLabs/dosier/issues o escribe a hola@trastealabs.com. Para un fallo de seguridad, mira [SECURITY.md](https://github.com/TrasteaLabs/dosier/blob/main/SECURITY.md).
