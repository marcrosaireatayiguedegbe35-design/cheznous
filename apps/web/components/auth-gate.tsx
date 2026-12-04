'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { t } from '../lib/i18n';
import { useSession } from '../lib/session';

export function AuthGate({ children }: { children: ReactNode }) {
  const { me } = useSession();
  if (me === undefined) return <main className="px-4 py-8">…</main>;
  if (me === null) {
    return (
      <main className="mx-auto max-w-xl px-4 py-8">
        <p>
          {t('publish.loginFirst')}{' '}
          <Link className="underline" href="/fr/connexion">
            {t('nav.login')}
          </Link>{' '}
          ·{' '}
          <Link className="underline" href="/fr/inscription">
            {t('nav.signup')}
          </Link>
        </p>
      </main>
    );
  }
  return <>{children}</>;
}
