# Flujos de GitHub Actions, para el día de abrir

Aquí están `check.yml`, `beta.yml` y `estable.yml`, ya escritos pero **sin activar**: GitHub solo ejecuta lo que está en `.github/workflows/`, y el repositorio privado de hoy no debe ejecutarlos.

El día de abrir el repositorio público (encargo 004), se mueven a `.github/workflows/` (`git mv .github/workflows-al-abrir .github/workflows`, y se borra este `README.md`), se suben los secretos con `tools/subir-secretos.ps1` y se escribe la huella en `firma.sha256`. Qué hace cada flujo y qué secretos pide: [docs/publicar.md](../../docs/publicar.md).
