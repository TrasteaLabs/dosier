/**
 * «Por completar» (decisión 0015): lo decide el usuario, nunca cuántos datos tiene la ficha.
 * Al guardar por el camino rápido, queda pendiente si se guarda sin nombre (solo una foto, un
 * pantallazo o un archivo) o si se elige «Completar luego». Editar no la pone ni la quita;
 * solo «Listo» la quita.
 */
export const quickSaveIsPending = (name: string | null | undefined, completeLater: boolean): boolean =>
  completeLater || !name?.trim()
