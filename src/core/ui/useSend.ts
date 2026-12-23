import { useCallback, useRef } from 'react'
import { sendFiles, type SendItem } from '../send'
import { useServices } from '../services'
import { useSnackbar } from './Snackbar'

/** `const send = useSend(); send(papeles)`: abre «Compartir» con ellos, y lo dice si no se puede. */
export function useSend(): (items: SendItem[]) => Promise<void> {
  const { files } = useServices()
  const snackbar = useSnackbar()
  // Copiar un papel grande tarda un momento: un segundo toque no abre otro «Compartir».
  const busy = useRef(false)
  return useCallback(
    async (items) => {
      if (busy.current || !items.length) return
      busy.current = true
      try {
        await sendFiles(files, items)
      } catch {
        snackbar(items.length === 1 ? 'No se pudo enviar el papel' : 'No se pudieron enviar los papeles')
      } finally {
        busy.current = false
      }
    },
    [files, snackbar],
  )
}
