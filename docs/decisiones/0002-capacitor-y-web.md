# 0002 · Construir con tecnología web empaquetada con Capacitor

- **Estado:** Aceptada
- **Fecha:** 2026-10-04

## Contexto

Ahora necesito una app Android. Más adelante quiero una interfaz web para el PC. La app tiene que poder usar la cámara, elegir archivos, aparecer en el menú *Compartir* de Android y, en el futuro, mandar notificaciones.

## Decisión

La app es una **aplicación web** (TypeScript + React, compilada con Vite) empaquetada como APK con **Capacitor**. Capacitor da acceso a lo nativo: cámara, archivos, SQLite, compartir y notificaciones.

Las versiones concretas de cada pieza y la librería de componentes se fijan al empezar a programar, y se anotan aquí o en una decisión nueva.

## Alternativas valoradas

- **Kotlin nativo**: la mejor integración con Android, pero la web habría que hacerla desde cero en otra tecnología.
- **Flutter**: buena app Android y tiene soporte web, pero es otro lenguaje (Dart) y su web es menos natural para una consulta en el PC.
- **React Native / Expo**: buena opción, pero su versión web es secundaria y se apoya en capas de compatibilidad.
- **PWA sin empaquetar**: no da APK, y el acceso al menú *Compartir* y a los archivos es más limitado.

## Consecuencias

- **El mismo código servirá para la web del PC**: la mayor parte de la interfaz y de la lógica se reutiliza.
- Compilar la APK requiere en el PC Node.js, un JDK y el SDK de Android.
- El acceso a la base de datos debe pasar por una capa propia, para que en la web se pueda usar otro almacenamiento sin tocar el resto de la app.
