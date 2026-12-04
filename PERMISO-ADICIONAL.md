# Permiso adicional (GPL-3.0, sección 7)

Dosier es GPL-3.0 ([LICENSE](LICENSE)). La app de Android se enlaza con el escáner de documentos de Google, ML Kit (`com.google.android.gms:play-services-mlkit-document-scanner` y las bibliotecas de los servicios de Google Play de las que depende), para escanear papeles con la cámara. Esas bibliotecas no son de código abierto: su ficha en el Maven de Google declara los [Términos del servicio de ML Kit](https://developers.google.com/ml-kit/terms), que a su vez remiten a los [Términos del servicio de las API de Google](https://developers.google.com/terms). Para que se pueda distribuir la app con ellas, quien tiene los derechos de Dosier añade este permiso, como deja la sección 7 de la licencia. El texto que vale es el inglés.

> **Additional permission under GNU GPL version 3 section 7**
>
> If you modify this Program, or any covered work, by linking or combining it with the Google Play services client
> libraries (`com.google.android.gms`, including `play-services-mlkit-document-scanner` and the libraries it depends
> on, such as `com.google.mlkit`), or a modified version of those libraries, containing parts covered by the terms of
> the ML Kit Terms of Service or the Google APIs Terms of Service, the licensors of this Program grant you additional
> permission to convey the resulting work.
>
> © 2026 Trastea Labs.

En llano:

- Se puede distribuir la APK con esas bibliotecas de Google aunque no sean libres; el resto de la GPL-3.0 sigue igual.
- Es el texto que propone la Free Software Foundation para enlazar con una biblioteca que no es libre ([preguntas frecuentes de la GPL](https://www.gnu.org/licenses/gpl-faq.html#GPLIncompatibleLibs)).
- Quien publique una versión modificada puede quitar este permiso de su copia (sección 7) y, por ejemplo, cambiar el escáner por uno abierto.
- Lo que se aporta al proyecto entra con la misma licencia y este mismo permiso ([CONTRIBUTING.md](CONTRIBUTING.md)).

La versión web no lleva estas bibliotecas: allí no hay escáner.
