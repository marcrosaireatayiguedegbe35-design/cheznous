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
      <AuthShell title={t('auth.gateTitle')} sub={t('publish.loginFirst')}>
        <Link
          className="lg4-go"
          href={`/fr/connexion?next=${encodeURIComponent(path ?? '/fr')}`}
          style={{ textDecoration: 'none' }}
        >
          {t('nav.login')}
        </Link>
        <Link className="lg4-ghost" href="/fr/inscription">
          {t('nav.signup')}
        </Link>
      </AuthShell>
    );
  }
  return <>{children}</>;
}
