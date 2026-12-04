'use client';
import Link from 'next/link';
import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { t } from '../lib/i18n';

function Eye({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.7" />
      {off && (
        <path
          d="M4 4l16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

/** Champ de saisie du modèle « carrière » : libellé au-dessus, bordure bleue. */
export function AuthField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="lg4-field">
      <span>{label}</span>
      {children}
      {hint && <small style={{ color: '#5c7894', fontSize: '.78rem' }}>{hint}</small>}
    </label>
  );
}

export function AuthPassword(props: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="lg4-pw">
      <input {...props} type={show ? 'text' : 'password'} />
      <button
        type="button"
        className="lg4-eye"
        aria-label={show ? t('auth.hide') : t('auth.show')}
        aria-pressed={show}
        onClick={() => setShow((v) => !v)}
      >
        <Eye off={show} />
      </button>
    </div>
  );
}

export function AuthError({ message }: { message?: string | null }) {
  return (
    <div aria-live="assertive">
      {message && (
        <p className="login-error" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}

/** Habillage plein écran commun à la connexion, l'inscription et l'écran « Pour publier ». */
export function AuthShell({
  title,
  sub,
  shake,
  children,
}: {
  title: ReactNode;
  sub?: string;
  shake?: number;
  children: ReactNode;
}) {
  return (
    <div className="lg4 lg4-fixed">
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <defs>
          <clipPath id="lg4wave" clipPathUnits="objectBoundingBox">
            <path d="M0 0H0.6C0.57 0.1 0.5 0.22 0.5 0.34C0.5 0.46 0.585 0.51 0.58 0.6C0.572 0.69 0.49 0.76 0.5 0.86C0.505 0.93 0.54 0.98 0.56 1H0Z" />
          </clipPath>
        </defs>
      </svg>
      <div className="lg4-photo" aria-hidden="true" />
      <h2 className="lg4-slogan">{t('auth.slogan')}</h2>
      <Link href="/fr" className="lg4-back">
        ← {t('auth.backHome')}
      </Link>
      <header className="lg4-top">
        <span className="lg4-logo">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M3.5 11 12 3.5 20.5 11M5.5 9.5V20h5v-5.5h3V20h5V9.5"
              fill="none"
              stroke="#0878b8"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="lg4-brand">CHEZ NOUS</span>
      </header>
      <main className="lg4-main">
        <h1 className="lg4-title">{title}</h1>
        {sub && <p className="lg4-sub">{sub}</p>}
        <div key={shake ?? 0} className={`lg4-form${shake ? ' shake' : ''}`}>
          {children}
          <p className="lg4-copy">© {new Date().getFullYear()} Chez Nous</p>
        </div>
      </main>
      <svg className="lg4-deco" viewBox="0 0 300 300" aria-hidden="true">
        <circle cx="185" cy="185" r="150" fill="none" stroke="#68b848" strokeWidth="1.2" />
        <circle cx="198" cy="198" r="150" fill="none" stroke="#0888c8" strokeWidth="1.2" />
        <circle cx="212" cy="215" r="150" fill="#0878b8" />
        <circle cx="262" cy="262" r="78" fill="#68b848" opacity=".92" />
      </svg>
    </div>
  );
}

export function AuthSubmit({ busy, children }: { busy?: boolean; children: ReactNode }) {
  return (
    <button type="submit" className={`lg4-go${busy ? ' busy' : ''}`} disabled={busy}>
      <i className="lg4-spin" aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}
