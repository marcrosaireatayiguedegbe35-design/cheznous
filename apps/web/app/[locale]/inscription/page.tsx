'use client';
import Link from 'next/link';
import { useState } from 'react';
import {
  AuthError,
  AuthField,
  AuthPassword,
  AuthShell,
  AuthSubmit,
} from '../../../components/auth-shell';
import { api, errMsg } from '../../../lib/api';
import { mergeFavs } from '../../../lib/favs';
import { t } from '../../../lib/i18n';
import { useSession } from '../../../lib/session';

export default function SignupPage() {
  const { refresh } = useSession();
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' });
  const [terms, setTerms] = useState(false);
  const [code, setCode] = useState('');
  const [dev, setDev] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <AuthShell
      title={step === 'form' ? t('auth.signupTitle') : t('auth.verifyTitle')}
      sub={step === 'form' ? t('auth.signupSub') : undefined}
      shake={shake}
    >
      {step === 'form' ? (
        <form
          style={{ display: 'contents' }}
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            setBusy(true);
            try {
              const r = await api('/auth/register', {
                body: {
                  name: f.name,
                  phone: f.phone,
                  email: f.email || undefined,
                  password: f.password,
                  acceptTerms: terms,
                },
              });
              setDev(r.devCode ?? '');
              setStep('otp');
              setBusy(false);
            } catch (x: any) {
              setErr(
                x.code === 'validation_error'
                  ? x.body.issues
                      .map((i: any) =>
                        t(`err.${i.message}`) !== `err.${i.message}`
                          ? t(`err.${i.message}`)
                          : `${i.path}: ${i.message}`,
                      )
                      .join(' · ')
                  : errMsg(x),
              );
              setShake((n) => n + 1);
              setBusy(false);
            }
          }}
        >
          <AuthError message={err} />
          <AuthField label={t('auth.name')}>
            <input required autoFocus autoComplete="name" value={f.name} onChange={set('name')} />
          </AuthField>
          <AuthField label={t('auth.phone')} hint={t('auth.phoneHint')}>
            <input
              required
              inputMode="tel"
              autoComplete="tel"
              value={f.phone}
              onChange={set('phone')}
            />
          </AuthField>
          <AuthField label={t('auth.emailOptional')}>
            <input type="email" autoComplete="email" value={f.email} onChange={set('email')} />
          </AuthField>
          <div className="lg4-field">
            <label htmlFor="pw">
              <span>{t('auth.password')}</span>
            </label>
            <AuthPassword
              id="pw"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder={t('auth.passwordHint')}
              value={f.password}
              onChange={set('password')}
            />
          </div>
          <label className="lg4-remember lg4-terms">
            <input
              type="checkbox"
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
              required
            />
            <span>
              {t('auth.accept')} <Link href="/fr/p/cgu">{t('auth.cgu')}</Link> {t('auth.and')}{' '}
              <Link href="/fr/p/confidentialite">{t('auth.privacy')}</Link>
            </span>
          </label>
          <AuthSubmit busy={busy}>{t('auth.createAccount')}</AuthSubmit>
        </form>
      ) : (
        <form
          style={{ display: 'contents' }}
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            setBusy(true);
            try {
              await api('/auth/otp/verify', { body: { phone: f.phone, code, purpose: 'signup' } });
              await mergeFavs();
              await refresh();
              location.href = '/fr/tableau-de-bord';
            } catch (x) {
              setErr(errMsg(x));
              setShake((n) => n + 1);
              setBusy(false);
            }
          }}
        >
          <p className="lg4-help" style={{ margin: '0 0 1.1rem' }}>
            {t('auth.codeSent')} {dev && <span>(dev : {dev})</span>}
          </p>
          <AuthError message={err} />
          <AuthField label={t('auth.code')}>
            <input
              required
              autoFocus
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </AuthField>
          <AuthSubmit busy={busy}>{t('auth.verify')}</AuthSubmit>
        </form>
      )}
      <p className="lg4-or">
        <Link href="/fr/connexion">{t('auth.haveAccount')}</Link>
      </p>
    </AuthShell>
  );
}
