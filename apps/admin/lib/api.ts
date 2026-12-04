export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public body: any,
  ) {
    super(code);
  }
}

const MESSAGES: Record<string, string> = {
  unauthenticated: 'Veuillez vous connecter.',
  forbidden: "Votre rôle n'a pas accès à cette action.",
  invalid_credentials: 'Numéro ou mot de passe incorrect.',
  account_locked: "Compte bloqué temporairement après trop d'essais.",
  validation_error: 'Certains champs sont invalides.',
  payment_not_refundable: 'Ce paiement ne peut pas être remboursé.',
  not_pending: "Cette annonce n'est plus en attente.",
  cannot_sanction_staff: "Un membre de l'équipe ne peut pas être sanctionné ici.",
};
export const errMsg = (e: unknown) =>
  e instanceof ApiError ? (MESSAGES[e.code] ?? `Erreur : ${e.code}`) : 'Une erreur est survenue.';

export async function api<T = any>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* corps non JSON (CSV) */
    data = text;
  }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'error', data);
  return data as T;
}
