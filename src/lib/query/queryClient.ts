import { QueryClient } from '@tanstack/react-query';

/**
 * Global QueryClient. Defaults per docs/02-architecture.md §3:
 * stale-while-revalidate feel, conservative retries, per-query overrides where needed.
 * Cache persistence (MMKV) lands with the offline milestone.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 24 * 60 * 60 * 1000,
      retry: 2,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});
