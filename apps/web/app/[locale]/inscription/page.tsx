'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AuthError, AuthInput, AuthShell, AuthSubmit } from '../../../components/auth-shell';
import { api, errMsg } from '../../../lib/api';
import { mergeFavs } from '../../../lib/favs';
import { t } from '../../../lib/i18n';
import { useSession } from '../../../lib/session';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** « koffi@gmail.com » → « k***@gmail.com » */
const maskEmail = (e: string) => e.replace(/^(.)[^@]*(@.*)$/, '$1***$2');

export default function SignupPage() {
  const { refresh } = useSession();
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '', confirm: '' });
  const [terms, setTerms] = useState(false);
  const [code, setCode] = useState('');
  const [dev, setDev] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const [wait, setWait] = useState(0);
  const [info, setInfo] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });
  const fail = (m: string) => {
    setErr(m);
    setShake((n) => n + 1);
    setBusy(false);
  };

  // Un compte pas encore confirmé (connexion refusée) arrive ici avec ?confirm=<téléphone> : code déjà renvoyé.
  useEffect(() => {
    const p = new URLSearchParams(location.search).get('confirm');
    if (p) {
      setF((x) => ({ ...x, phone: p }));
      setInfo(t('auth.codeSent'));
      setStep('otp');
      setWait(45);
    }
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const resend = async () => {
    setErr(null);
    try {
      const r = await api('/auth/otp/send', { body: { phone: f.phone, purpose: 'signup' } });
      setDev(r.devCode ?? '');
      setInfo(t('auth.codeSent'));
      setWait(60);
    } catch (x) {
      setErr(errMsg(x));
    }
  };

  return (
    <AuthShell
      title={step === 'form' ? t('auth.signupTitle') : t('auth.verifyTitle')}
      sub={step === 'form' ? t('auth.signupSub') : undefined}
      shake={shake}
      closeHref={step === 'form' ? '/fr' : '/fr/inscription'}
    >
      {step === 'form' ? (
        <form
          style={{ display: 'contents' }}
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            if (!f.name.trim() || !f.phone.trim() || !f.email.trim() || !f.password)
              return fail(t('err.generic_fields'));
            if (!EMAIL_RE.test(f.email.trim())) return fail(t('err.invalid_email'));
            if (f.password.length < 8) return fail(t('auth.passwordHint'));
            if (f.password !== f.confirm) return fail(t('auth.passwordMismatch'));
            if (!terms) return fail(t('err.terms_required'));
            setBusy(true);
            try {
              const r = await api('/auth/register', {
                body: {
                  name: f.name,
                  phone: f.phone,
                  email: f.email.trim(),
                  password: f.password,
                  acceptTerms: terms,
                },
              });
              setDev(r.devCode ?? '');
              setInfo(t('auth.codeSentTo', { email: maskEmail(f.email.trim()) }));
              setWait(45);
              setStep('otp');
              setBusy(false);
            } catch (x: any) {
              fail(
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
            }
          }}
        >
          <AuthError message={err} />
          <AuthInput
            icon="user"
            label={t('auth.name')}
            autoComplete="name"
            autoFocus
            value={f.name}
            onChange={set('name')}
          />
          <AuthInput
            icon="phone"
            label={t('auth.phone')}
            hint={t('auth.phoneHint')}
            inputMode="tel"
            autoComplete="tel"
            value={f.phone}
            onChange={set('phone')}
          />
          <AuthInput
            icon="mail"
            type="email"
            label={t('auth.email')}
            hint={t('auth.emailHint')}
            autoComplete="email"
            value={f.email}
            onChange={set('email')}
          />
          <AuthInput
            icon="lock"
            type="password"
            label={t('auth.password')}
            placeholder={t('auth.passwordHint')}
            autoComplete="new-password"
            value={f.password}
            onChange={set('password')}
          />
          <AuthInput
            icon="lock"
            type="password"
            label={t('auth.confirm')}
            autoComplete="new-password"
            value={f.confirm}
            onChange={set('confirm')}
          />
          <label className="al-check">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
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
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            if (code.length !== 6) return fail(t('auth.code'));
            setBusy(true);
            try {
              await api('/auth/otp/verify', { body: { phone: f.phone, code, purpose: 'signup' } });
              await mergeFavs();
              await refresh();
              location.href = '/fr/tableau-de-bord';
            } catch (x) {
              fail(errMsg(x));
            }
          }}
        >
          {info && (
            <p className="al-banner ok" role="status">
              {info} {dev && <span>(dev : {dev})</span>}
            </p>
          )}
          <AuthError message={err} />
          <input
            className="al-otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            placeholder="••••••"
            aria-label={t('auth.code')}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <AuthSubmit busy={busy}>{t('auth.verify')}</AuthSubmit>
          <p className="al-foot">
            <button type="button" className="al-link" onClick={resend} disabled={wait > 0}>
              {wait > 0 ? t('auth.resendIn', { s: wait }) : t('auth.resend')}
            </button>
          </p>
        </form>
      )}
      <p className="al-foot">
        {t('auth.haveAccountShort')} <Link href="/fr/connexion">{t('auth.loginShort')}</Link>
      </p>
    </AuthShell>
  );
}
