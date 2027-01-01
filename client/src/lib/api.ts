import { QueryClient, useMutation, useQuery } from '@tanstack/react-query'

export class ApiError extends Error {
  constructor(message: string, public details?: Record<string, string>) { super(message) }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(data?.error ?? 'Something went wrong. Try again.', data?.details)
  return data as T
}

export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } })

/** Polls, so a client tab and a staff tab open side by side stay in step. */
export const useGet = <T,>(path: string) =>
  useQuery({ queryKey: [path], queryFn: () => api<T>('GET', path), refetchInterval: 4000 })

/** Runs a write, then refreshes everything on screen. */
export const useSend = <V, R = unknown>(send: (input: V) => Promise<R>) =>
  useMutation({ mutationFn: send, onSuccess: () => queryClient.invalidateQueries() })
