# Versión 0.2: Documentos

> **Superado en lo de carpetas y bandeja** por la decisión [0015](decisiones/0015-guardar-facil.md) (encargo 002, versión 0.4): los documentos ya no van en carpetas ni hay bandeja de entrada; se ordenan por tipo, con filtro por persona, y lo pendiente se marca «por completar». La tabla de carpetas y sus datos se conservan, pero ya no se ven. Lo demás de este documento sigue vigente. Se deja tal como se entregó, como historia.

> Siguiente versión de PersonalOS. Objetivo: **que cada papel de casa esté en la app y en su carpeta física, y encontrarlo en segundos**. Decisión de fondo: [0009](decisiones/0009-modulo-documentos.md).
>
> Después vienen la **0.3, copia en Google Drive** ([0010](decisiones/0010-copia-en-google-drive.md)), y la **0.4, IA con Gemini** ([0011](decisiones/0011-ia-con-gemini.md)). Esta versión sigue sin internet.

## Alcance

- **Personas de casa** (núcleo): nombre y color. Se gestionan en Ajustes.
- **Módulo Documentos**, con acceso propio en Inicio.
- **Carpetas**: las crea el usuario (nombre, color o icono, persona y qué tipos guarda). Se pueden reordenar y archivar, pero no borrar.
  - Se agrupan en bloques: uno por persona y «Casa» para las comunes ([0013](decisiones/0013-carpetas-por-persona-y-de-la-casa.md)).
  - Carpetas sugeridas con un toque por bloque (Salud, Banco, Seguros…).
  - Al dar de alta un papel, la app propone la carpeta según su tipo y su persona.
- **Documento**:

| Campo | Notas |
|---|---|
| Título* | Único obligatorio |
| Carpeta | Propuesta por el tipo y la persona. Si no tiene, el documento está en la bandeja de entrada |
| Tipo | De serie: informe médico, analítica, receta, seguro, contrato, factura, escritura, certificado, identificación, nómina, banco, impuestos, título o expediente, otro. Se pueden añadir tipos propios |
| Persona | Por defecto, la de la carpeta |
| Fecha del documento y emisor | |
| Caducidad | Opcional. Si la tiene, aparece en Próximamente |
| Datos clave | Libres, como los datos extra de las cosas (nº de póliza, médico, importe…) |
| Páginas | Adjuntos del núcleo: PDF o fotos |
| Notas | |
| Enlaces | A un vehículo, a Mi casa o a una cosa del inventario |

- **Meter documentos**:
  - **Escanear**: escáner de documentos de Google (ML Kit), varias páginas en un PDF.
  - Elegir un archivo o una foto.
  - Compartir desde otra app. «Compartir» ofrece ahora también *Documentos*.

  Todo cae en la **bandeja de entrada** si no se elige carpeta en el momento.
- **Archivar**: al elegir la carpeta, la app muestra «Guárdalo en la carpeta *X*».
- **Fichas de Vehículos y Mi casa**: su sección de documentos pasa a mostrar los documentos enlazados, con un botón para añadir uno que ya sale enlazado y en la carpeta propuesta.
- **Migración** de los documentos actuales de Vehículos y Mi casa a Documentos, sin perder nada. Las copias `.zip` antiguas siguen importándose.
- **Buscador**: añade el título, el emisor, los datos clave y las notas de los documentos.
- **Copia de seguridad**: incluye el módulo `documents` y las personas.

## Pantallas

1. **Documentos**: la bandeja de entrada arriba (si tiene algo) y debajo las carpetas por bloques (cada persona y «Casa») con su número de documentos. Filtro por persona.
2. **Carpeta**: los documentos de la carpeta, del más reciente al más antiguo, con filtro por tipo.
3. **Ficha de documento**: sus datos, el visor de las páginas, los enlaces y la carpeta física.
4. **Formulario de documento**: alta y edición.
5. **Ajustes**: personas, carpetas y tipos.

## Fuera de esta versión

Google Drive, IA, OCR o búsqueda dentro del texto de los PDF, avisos y notificaciones, y los papeles de las cosas del inventario (siguen siendo adjuntos de cada cosa).

## Criterios de "hecho"

- Creo las personas y las carpetas que tengo en casa.
- Escaneo un papel de varias páginas, lo archivo en su carpeta y la app me dice dónde guardarlo.
- Respondo en **menos de 10 segundos** a preguntas como:
  - ¿Dónde está la última analítica de Nora?
  - ¿Qué documentos tengo del coche?
  - ¿Cuándo caduca el seguro de la moto?
- Los documentos que había en el coche, en la moto y en Mi casa aparecen en Documentos, enlazados a su ficha.
- Importo la copia `inventario-inicial` de la 0.1 y el contrato de la moto aparece en Documentos.
- Exporto, reinstalo e importo: está todo.
