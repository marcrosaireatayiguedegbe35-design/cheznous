'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { t } from '../lib/i18n';
import { useSession } from '../lib/session';
import { AuthShell } from './auth-shell';
import { PageLoading } from './page-loading';

export function AuthGate({ children }: { children: ReactNode }) {
  const { me } = useSession();
  const path = usePathname();
  if (me === undefined) return <PageLoading />;
  if (me === null) {
    return (
      <AuthShell title={t('auth.gateTitle')} sub={t('auth.gateSub')}>
        <Link className="al-btn" href={`/fr/connexion?next=${encodeURIComponent(path ?? '/fr')}`}>
          {t('nav.login')}
        </Link>
        <Link className="al-btn ghost" href="/fr/inscription">
          {t('nav.signup')}
        </Link>
      </AuthShell>
    );
  }
  return <>{children}</>;
}
