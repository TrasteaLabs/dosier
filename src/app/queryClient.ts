import { QueryClient, type DefaultOptions } from '@tanstack/react-query'

/** Si una lectura falla, la pantalla lo dice (ErrorScreen) en vez de hacerse pasar por vacía. */
export const queryOptions: DefaultOptions = { queries: { staleTime: Infinity, retry: false, refetchOnWindowFocus: false, throwOnError: true } }

export const queryClient = new QueryClient({ defaultOptions: queryOptions })
