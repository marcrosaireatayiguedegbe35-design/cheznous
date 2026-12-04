'use client';
import { t } from '../lib/i18n';
import { useSession } from '../lib/session';

export function Greeting() {
  const { me } = useSession();
  const first = me?.name?.split(' ')[0];
  return (
    <p className="text-lg font-semibold text-white/90">
      {first ? t('home.hello', { name: first }) : t('home.welcome')}
    </p>
  );
}
