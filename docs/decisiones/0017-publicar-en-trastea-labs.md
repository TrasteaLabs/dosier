# 0017 · Publicar en Trastea Labs: identificador nuevo, actualizador e internet solo para él

- **Estado:** Aceptada
- **Fecha:** 2026-12-04

## Contexto

Dosier va a ser una app pública de Trastea Labs, como Tiempo y Cuaderno: repositorio público, una beta firmada en cada cambio a `main`, una estable que promociona la misma APK, y la versión publicada es la que usa su autor. Hasta ahora la app se instalaba a mano, sin internet ([0001](0001-app-android-local-sin-servidor.md)), con un identificador de uso privado y firmada con una clave de casa.

## Decisión

- **Identificador nuevo: `com.trastealabs.dosier`** (la de pruebas, `com.trastealabs.dosier.debug`). Es otra app para Android: se instala al lado de la de antes y no ve sus datos. Los datos pasan por la copia de seguridad (la «mudanza»): la primera pantalla de la app sin datos ofrece traer una copia.
- **Clave de firma nueva**, solo para las versiones publicadas, fuera del repositorio (`~/.dosier/` en el PC, secretos en GitHub). Su huella SHA-256 es pública y está en `firma.sha256`.
- **Actualizador dentro de la app**, copiado de Cuaderno: en Ajustes › Actualizaciones pregunta a GitHub por la lista pública de versiones de `TrasteaLabs/dosier`, baja la nueva cuando se pide, comprueba que es la misma firma (la instalada y, cuando esté escrita, la de `firma.sha256`), el mismo paquete, la versión anunciada y el SHA-256 que da GitHub, y la pasa al instalador de Android. Se pregunta al abrir Ajustes (como mucho una vez por hora) y con «Buscar ahora»; nunca en segundo plano.
- **Permiso de internet**, y su único uso es el actualizador (aceptado por el usuario el 3-12-2026). Con él llega `REQUEST_INSTALL_PACKAGES`, sin el que Android no deja instalar la versión bajada. El escáner de ML Kit trae un módulo de estadísticas de Google (datatransport): la versión de entrega le quita su destino en el manifiesto, así que no envía nada.
- **Licencia GPL-3.0**, con un permiso adicional para enlazar con los servicios de Google Play (el escáner), como Cuaderno.
- El formato de la copia (`personalos-backup`) y el nombre de la base de datos **no cambian**: las copias de la app de antes entran en la nueva.

Sustituye a [0001](0001-app-android-local-sin-servidor.md) en lo de «sin internet» y en cómo se actualiza (antes, instalando la APK a mano encima).

## Alternativas valoradas

- **Mantener `com.alvaro.personalos`**: evitaría la mudanza, pero publica el nombre de casa y obliga a publicar con la clave de casa.
- **Publicar sin actualizador** (descargar a mano desde GitHub): sin internet, pero las actualizaciones dependen de acordarse de mirar. Tiempo y Cuaderno ya tienen el mismo actualizador probado.
- **Comprobar en segundo plano** (como Cuaderno, una vez al día al abrir la app): el plan pidió solo al abrir Ajustes y con un botón.

## Consecuencias

- La app ya no es «sin internet»: lo es para todo salvo preguntar a GitHub. `PRIVACY.md` lo cuenta tal cual.
- Si se pierde la clave nueva, no se pueden publicar actualizaciones que se instalen encima: hay que guardar una copia fuera del PC el día de crearla.
- La mudanza es un paso del usuario (copia en la app de antes, traerla en la nueva). La app de antes no se desinstala hasta haber comprobado la nueva.
