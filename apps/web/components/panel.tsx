import type { ReactNode } from 'react';

/** Panneau blanc arrondi à ombre douce (modèle LoveLink). */
export function Panel({
  title,
  id,
  danger,
  children,
}: {
  title?: string;
  id?: string;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={`mb-4 rounded-3xl bg-white p-5 shadow-card ${danger ? 'ring-[1.5px] ring-brand/35' : ''}`}
    >
      {title && <h2 className="mb-2 text-lg font-extrabold">{title}</h2>}
      {children}
    </section>
  );
}

/** Ligne « libellé — valeur » séparée par un filet. */
export function Kv({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-brand/10 py-3 text-[0.95rem] last:border-b-0">
      <span className="text-muted">{label}</span>
      <b className="break-all text-right">{children}</b>
    </div>
  );
}

export const pillBtn =
  'inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-br from-brand to-[#14664f] px-6 font-bold text-white shadow-card disabled:opacity-50';
export const ghostBtn =
  'inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-brand-soft px-6 font-bold text-brand disabled:opacity-50';
export const dangerBtn =
  'inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-6 font-bold text-brand shadow-[inset_0_0_0_1.5px_rgb(12,74,58)] disabled:opacity-50';

/** Petit bouton rond (actions secondaires sur une carte). */
export const chipBtn =
  'inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full bg-brand-soft px-4 text-sm font-bold text-brand disabled:opacity-50';
export const chipBtnDanger =
  'inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full px-4 text-sm font-bold text-red-700 shadow-[inset_0_0_0_1.5px_rgb(185,28,28,0.35)]';

const TONES = {
  ok: 'bg-brand-soft text-brand',
  warn: 'bg-warn-bg text-warn',
  bad: 'bg-red-50 text-red-700',
  mute: 'bg-chip text-muted',
} as const;

/** Pastille de statut. */
export function Pill({
  tone = 'mute',
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
