import { QueryClient, type DefaultOptions } from '@tanstack/react-query'

/** Lo leído se queda hasta que algo cambia (`gcTime`): al volver a una lista está donde se dejó. Sin red también se lee y se guarda: todo está en el móvil (`networkMode`). Si una lectura falla, la pantalla lo dice (ErrorScreen) en vez de hacerse pasar por vacía. */
export const queryOptions: DefaultOptions = {
  queries: { staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnWindowFocus: false, throwOnError: true, networkMode: 'always' },
  mutations: { networkMode: 'always' },
}

export const queryClient = new QueryClient({ defaultOptions: queryOptions })
