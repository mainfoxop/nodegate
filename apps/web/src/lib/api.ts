export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(path, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    headers: opts.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: 'include',
  });
  const data = r.headers.get('content-type')?.includes('json') ? await r.json() : null;
  if (!r.ok) {
    if (r.status === 401 && typeof window !== 'undefined' && window.location.pathname.startsWith('/painel') && data?.code !== 'totp_required') {
      window.location.href = '/login?next=' + encodeURIComponent(window.location.pathname);
    }
    throw new ApiError(r.status, data?.error || `Erro ${r.status}`, data?.code);
  }
  return data as T;
}

export const fetcher = <T,>(path: string) => api<T>(path);
