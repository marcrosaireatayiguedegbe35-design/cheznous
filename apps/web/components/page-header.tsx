'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Icon } from '@plateforme/ui';

/** Barre de titre (modèle LoveLink) : bouton retour carré blanc, titre centré en gras, emplacement libre à droite. */
export function PageHeader({
  title,
  right,
  back = true,
  backHref,
  onBack,
}: {
  title: string;
  right?: ReactNode;
  back?: boolean;
  backHref?: string;
  onBack?: () => void;
}) {
  const router = useRouter();
  const btn =
    'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-brand shadow-card';
  return (
    <header className="flex items-center justify-between gap-3 pb-4 pt-1">
      {back ? (
        backHref && !onBack ? (
          <Link href={backHref} aria-label="Retour" className={btn}>
            <Icon name="back" />
          </Link>
        ) : (
          <button
            type="button"
            aria-label="Retour"
            onClick={() => (onBack ? onBack() : router.back())}
            className={btn}
          >
            <Icon name="back" />
          </button>
        )
      ) : (
        <span className="h-11 w-11 shrink-0" />
      )}
      <h1 className="flex-1 text-center text-xl font-extrabold">{title}</h1>
      {right ?? <span className="h-11 w-11 shrink-0" />}
    </header>
  );
}
