import { QueryClient, type DefaultOptions } from '@tanstack/react-query'

/** Sin red también se lee y se guarda: todo está en el móvil (`networkMode`). Si una lectura falla, la pantalla lo dice (ErrorScreen) en vez de hacerse pasar por vacía. */
export const queryOptions: DefaultOptions = {
  queries: { staleTime: Infinity, retry: false, refetchOnWindowFocus: false, throwOnError: true, networkMode: 'always' },
  mutations: { networkMode: 'always' },
}

export const queryClient = new QueryClient({ defaultOptions: queryOptions })
