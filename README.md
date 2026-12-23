# Dosier

Dosier es un archivador para Android, de Trastea Labs: la casa, los vehículos y los papeles de cada persona, ordenados y a mano en el móvil. Es de código abierto, no tiene cuentas ni anuncios y no recoge ningún dato.

Empezó porque los papeles que importan (la garantía de la lavadora, el seguro del coche, la última analítica) siempre estaban en otro sitio el día que hacían falta. Dosier los guarda junto a lo que tienen alrededor, para encontrarlos en segundos.

## Qué hace

- **Hogar:** las cosas de casa por estancias, con su foto, marca, modelo, número de serie, compra, garantía, manual y factura.
- **Plano de la casa:** las estancias por plantas, con sus medidas, puertas y ventanas, los muebles y las cosas guardadas en su sitio, y qué falta por comprobar con el metro.
- **Vehículos:** cada coche o moto con su matrícula, ITV, seguro e impuesto, el historial de mantenimiento y averías, y los kilómetros en el tiempo.
- **Documentos:** los papeles de cada persona (salud, identidad, banco, seguros, impuestos…), ordenados por tipo. Se escanean con la cámara, se eligen de los archivos o llegan desde «Compartir» en otra app.
- **Todo enlazado:** un papel se vincula a una cosa o a un vehículo y se ve desde los dos lados.
- **Lo que vence:** garantías, ITV, seguros y papeles que caducan, en Inicio y, si los enciendes, con un aviso en el móvil.
- **Buscador** en todo y **copia de seguridad** en un `.zip` que guardas donde quieras.

## Qué no hace

- **No tiene cuentas, anuncios, analítica ni servidores propios.** Todo se guarda en el móvil.
- **No se conecta a internet** salvo para mirar en GitHub si hay una versión nueva de la app.
- **No decide por ti qué guardar.** Entra lo que tú quieras.

## Instalarla

1. Entra en las [Releases](https://github.com/TrasteaLabs/dosier/releases) y baja el fichero `.apk` de la última versión estable.
2. Ábrelo en el móvil. La primera vez, Android te pedirá permitir instalar apps desde el navegador o el gestor de ficheros que uses.
3. Si Google Play Protect dice que no conoce a este desarrollador, toca **Más detalles › Instalar de todas formas**. Pasa con las apps que no vienen de Play Store. Si prefieres comprobar antes qué instalas, el código está aquí y cada versión trae su SHA-256 en Releases.
4. Necesitas Android 7 o superior.

Después no hace falta volver a GitHub. Al abrir Ajustes, la app mira si hay una versión nueva (como mucho una vez por hora) y la instala cuando tú se lo pides, en Ajustes › Actualizaciones. Ahí mismo puedes pedir también las betas, que salen antes y pueden traer fallos.

**¿Vienes de una versión anterior?** Haz una copia en la app de antes (Ajustes › Copia de seguridad) y, en la nueva, toca «Traer una copia» en la primera pantalla.

## Permisos, y para qué

- **Internet:** solo para buscar versiones nuevas de Dosier en GitHub y bajarlas cuando tú lo pides.
- **Instalar paquetes:** instalar esa versión nueva. Android pide además permitir «instalar apps desconocidas» para Dosier.
- **Notificaciones, arranque del móvil y mantenerlo despierto un momento:** los avisos de lo que vence, si los enciendes, también después de reiniciar. Son alarmas no exactas: Dosier no pide el permiso de alarmas exactas.
- **Vibración:** un toque corto al guardar.
- **Huella o desbloqueo del móvil:** los pide la librería de la base de datos; Dosier no los usa.

La cámara y los archivos se usan con las pantallas del propio Android, sin permiso aparte: Dosier solo recibe la foto o el archivo que eliges.

## Privacidad, en corto

Todo lo que guardas se queda en el móvil. Lo único que sale es lo que tú decides: la copia de seguridad que exportes y lo que compartas con otra app. La app mira en GitHub si hay versión nueva sin enviar nada tuyo. Los detalles están en [PRIVACY.md](PRIVACY.md).

## Compilarla

Necesitas Node 24, JDK 21 y el SDK de Android.

```
npm ci
npm run check
npm run dev
npx vite build && npx cap sync android
cd android && ./gradlew assembleDebug
```

`npm run check` pasa el lint, el tipado y los tests. `npm run dev` arranca la web en el puerto 5173, con la base de datos en el navegador. `assembleDebug` compila «Dosier (pruebas)», que se instala al lado de la app normal sin tocar sus datos. La versión de release necesita una clave de firma propia, que se pasa a Gradle con las propiedades `DOSIER_STORE_FILE`, `DOSIER_STORE_PASSWORD`, `DOSIER_KEY_ALIAS` y `DOSIER_KEY_PASSWORD`; sin ellas sale sin firmar.

Cómo está hecha: la [visión](docs/VISION.md), el [diseño](DESIGN.md) (Cristal), las [decisiones](docs/decisiones/) y cómo [se publica](docs/publicar.md).

Para colaborar, mira [CONTRIBUTING.md](CONTRIBUTING.md). Para avisar de un fallo de seguridad, [SECURITY.md](SECURITY.md). Las licencias de lo que lleva dentro, en [TERCEROS.md](TERCEROS.md).

## Contacto

Fallos e ideas, en los [issues](https://github.com/TrasteaLabs/dosier/issues). Para lo demás, hola@trastealabs.com.

## Cómo se hace

Dosier se hace con ayuda de inteligencia artificial. El código lo escriben modelos, sobre todo Claude Code, y el trabajo se organiza con Becario, un plugin de Claude Code. Qué hace la app, el diseño y qué enseña cada pantalla los decide una persona.

## Licencia

GPL-3.0 (ver [LICENSE](LICENSE)), con un [permiso adicional](PERMISO-ADICIONAL.md) para enlazar con el escáner de documentos de Google (ML Kit, de los servicios de Google Play). © 2026 Trastea Labs.

El nombre «Dosier», el nombre «Trastea Labs» y el icono no entran en la licencia. Quien publique una copia modificada debe hacerlo con otro nombre y otro icono.
