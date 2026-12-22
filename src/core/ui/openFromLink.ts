import { useEffect } from 'react'
import { useSearchParams } from 'react-router'

/**
 * Una ficha abierta con una de sus hojas ya desplegada (`?dato=itv`, desde «Poner la fecha nueva»). Se quita de la
 * dirección al abrirla, para que volver atrás no la abra otra vez.
 */
export function useOpenFromLink(open: (sheet: string, params: URLSearchParams) => void) {
  const [params, setParams] = useSearchParams()
  const sheet = params.get('dato')
  useEffect(() => {
    if (!sheet) return
    open(sheet, params)
    setParams({}, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando llega uno
  }, [sheet])
}
