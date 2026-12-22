import { createContext, useContext, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isRestoring } from './backup'
import type { Db } from './db/types'
import type { FileStore } from './files/types'
import type { AppModule } from './modules/types'
import { useSnackbar } from './ui/Snackbar'

export interface Services {
  db: Db
  files: FileStore
  modules: AppModule[]
}

const ServicesContext = createContext<Services | null>(null)

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>
}

export function useServices(): Services {
  const s = useContext(ServicesContext)
  if (!s) throw new Error('useServices fuera de ServicesProvider')
  return s
}

/** Lectura de datos con caché. La clave identifica la consulta. */
export function useDbQuery<T>(key: readonly unknown[], fn: (s: Services) => Promise<T>, enabled = true) {
  const services = useServices()
  return useQuery({ queryKey: key, queryFn: () => fn(services), enabled })
}

/**
 * Escritura. Al terminar se invalidan todas las consultas: los datos son pocos y así ninguna
 * pantalla se queda con información vieja. Si falla, sale el aviso de `failed`; con `null`, lo cuenta quien la llama.
 */
export function useDbMutation<A, R>(fn: (s: Services, args: A) => Promise<R>, failed: string | null = 'No se pudo guardar') {
  const services = useServices()
  const snackbar = useSnackbar()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (args: A) => {
      if (isRestoring()) return Promise.reject(new Error('Se está importando una copia'))
      return fn(services, args)
    },
    onSuccess: () => client.invalidateQueries(),
    onError: (e) => {
      console.error(e)
      if (failed) snackbar(failed)
    },
  })
}
