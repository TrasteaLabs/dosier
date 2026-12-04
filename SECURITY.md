# Seguridad

## Cómo avisar de un fallo

Si encuentras un fallo de seguridad, no lo publiques en un issue. Avísanos en privado con los avisos de seguridad de GitHub: en el repositorio, pestaña **Security** › **Report a vulnerability**. Si no tienes cuenta de GitHub, escribe a hola@trastealabs.com.

Cuenta qué has visto, cómo repetirlo y en qué versión (Ajustes › Acerca de). No incluyas copias de seguridad, documentos ni datos de nadie.

## Qué versión se cuida

Solo la última versión publicada en las [Releases](https://github.com/TrasteaLabs/dosier/releases).

## Qué comprueba el actualizador

Antes de instalar una versión nueva, la app comprueba:

- que el SHA-256 del fichero bajado coincide con el que da GitHub;
- que el paquete es el de Dosier y la versión es mayor que la instalada;
- que está firmado con el mismo certificado que la app instalada y con el de `firma.sha256`.

Si algo no cuadra, borra el fichero y no instala nada.

## Lo que guarda la app

Lo que guardas se queda en el móvil, dentro de la app. Las copias de seguridad (`.zip`) no van cifradas: quien tenga el archivo puede leerlo. Guárdalas en un sitio de confianza.
