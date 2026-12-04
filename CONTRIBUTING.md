# Colaborar

Gracias por querer ayudar.

## Antes de empezar

Para un cambio grande, abre antes un [issue](https://github.com/TrasteaLabs/dosier/issues) y lo hablamos: así no se pierde tu trabajo. Los arreglos pequeños puedes mandarlos directamente.

Dosier es un archivador para el móvil: las cosas, los vehículos y los papeles de cada persona, sin cuentas ni servidores. Lo que se sale de eso (otro tipo de app, un servidor propio, analítica) se discute antes, porque lo normal es que no entre.

## Compilar y comprobar

Necesitas Node 24, JDK 21 y el SDK de Android. Antes de dar un cambio por bueno, tiene que pasar:

```
npm ci
npm run check
```

`npm run dev` arranca la web en el puerto 5173, con la base de datos en el navegador. Para Android, `npx vite build && npx cap sync android` y después `cd android && ./gradlew assembleDebug` compila «Dosier (pruebas)».

## Reglas

- La interfaz, los textos de la app, la documentación y los mensajes de commit, en español. El código y sus nombres, en inglés.
- Los datos de quien usa la app son lo más importante: borrado lógico, cada cambio de estructura en una migración y las copias antiguas se siguen pudiendo importar.
- Nada sale del móvil sin que quien la usa lo pida: ni analítica ni telemetría.
- En los tests, datos inventados: nunca datos reales de nadie ni llamadas a GitHub.
- No pegues claves de firma, copias de seguridad ni fotos o papeles tuyos en issues, commits o capturas.
- Todo lo visual sale de los tokens de `src/core/ui/tokens.css` y sigue [DESIGN.md](DESIGN.md).
- Una dependencia nueva se pregunta antes en un issue.
- Las decisiones de arquitectura se apuntan en [docs/decisiones/](docs/decisiones/).

## Licencia

Lo que aportes se publica con la misma licencia del proyecto, GPL-3.0 (ver [LICENSE](LICENSE)), con su [permiso adicional](PERMISO-ADICIONAL.md) para enlazar con el escáner de Google. El nombre «Dosier», «Trastea Labs» y el icono no entran en la licencia.
