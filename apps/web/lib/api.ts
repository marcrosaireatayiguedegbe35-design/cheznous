import { createTranslator } from '@plateforme/shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public body: any,
  ) {
    super(code);
  }
}

const t = createTranslator('fr');

/** Message lisible en français simple pour un code d'erreur de l'API. */
export function errMsg(e: unknown): string {
  if (e instanceof ApiError) {
    const key = `err.${e.code}`;
    const m = t(key);
    if (m !== key) return m.replace('{max}', String(e.body?.errors?.[0]?.params?.max ?? ''));
    return t('err.generic');
  }
  return t('err.generic');
}

export const fieldErrMsg = (code: string, params?: any) => {
  const m = t(`err.${code}`);
  return m === `err.${code}`
    ? code
    : m.replace('{max}', String(params?.max ?? '3')).replace('{min}', String(params?.min ?? ''));
};

/** Appel depuis le navigateur (même origine, cookie de session). */
export async function api<T = any>(
  path: string,
  init: { method?: string; body?: unknown; formData?: FormData } = {},
): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    method: init.method ?? (init.body || init.formData ? 'POST' : 'GET'),
    credentials: 'include',
    headers: init.formData ? undefined : { 'Content-Type': 'application/json' },
    body: init.formData ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
  });
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'error', data);
  return data as T;
}
const safeJson = (s: string) => {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
};

/** Appel depuis un composant serveur (pages publiques, SEO). */
export async function serverApi<T = any>(path: string): Promise<T | null> {
  const base = process.env.API_URL || 'http://localhost:4000';
  try {
    const res = await fetch(`${base}/api/v1${path}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
