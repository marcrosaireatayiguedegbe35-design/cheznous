'use client';
import Link from 'next/link';
import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import type { IconName } from '@plateforme/ui';
import { t } from '../lib/i18n';
import { Pill, Stage } from './stage';

const PHOTO = '/how-hero.webp';

function Eye({ off }: { off: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      {off && (
        <path
          d="M4 4l16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

/** Champ en pilule (format « Scène ») : icône, texte d'aide dans le champ, œil pour les mots de passe. */
export function AuthInput({
  icon,
  label,
  error,
  hint,
  type = 'text',
  ...props
}: { icon?: IconName; label: string; error?: string | null; hint?: string } & Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type'
> & { type?: string }) {
  const [show, setShow] = useState(false);
  const isPw = type === 'password';
  return (
    <Pill icon={icon} hint={hint} error={error ?? undefined}>
      <input
        aria-label={label}
        type={isPw && show ? 'text' : type}
        placeholder={props.placeholder ?? label}
        {...props}
      />
      {isPw && (
        <button
          type="button"
          className="al-eye"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? t('auth.hide') : t('auth.show')}
          aria-pressed={show}
        >
          <Eye off={show} />
        </button>
      )}
    </Pill>
  );
}

export function AuthError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p className="al-banner" role="alert">
      {message}
    </p>
  );
}

export const LegalFooter = () => (
  <nav className="al-legal" aria-label="Informations légales">
    <Link href="/fr/p/cgu">{t('auth.cgu')}</Link>
    <span aria-hidden="true">·</span>
    <Link href="/fr/p/confidentialite">{t('auth.privacyShort')}</Link>
    <span aria-hidden="true">·</span>
    <Link href="/fr/p/mentions-legales">{t('auth.legalNotice')}</Link>
  </nav>
);

/** Habillage commun : le format « Scène » de LoveLink (photo pleine page, titre, champs en pilule, gros bouton rond). */
export function AuthShell({
  title,
  sub,
  shake,
  closeHref = '/fr',
  children,
}: {
  title: string;
  sub?: string;
  shake?: number;
  closeHref?: string;
  children: ReactNode;
}) {
  return (
    <Stage img={PHOTO} title={title} lead={sub} backHref={closeHref}>
      <div key={shake ?? 0} className={`al-form${shake ? ' shake' : ''}`}>
        {children}
        <LegalFooter />
      </div>
    </Stage>
  );
}

export function AuthSubmit({ busy, children }: { busy?: boolean; children: ReactNode }) {
  return (
    <button type="submit" className={`al-btn${busy ? ' busy' : ''}`} disabled={busy}>
      <i className="al-spin" aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}
