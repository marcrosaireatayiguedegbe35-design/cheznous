'use client';
import Link from 'next/link';
import { useState } from 'react';
import { AuthError, AuthShell, AuthSubmit, AuthInput } from '../../../components/auth-shell';
import { api, errMsg } from '../../../lib/api';
import { mergeFavs } from '../../../lib/favs';
import { t } from '../../../lib/i18n';
import { useSession } from '../../../lib/session';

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
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });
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
            if (!f.name.trim() || !f.phone.trim() || !f.password) {
              setErr(t('err.generic_fields'));
              setShake((n) => n + 1);
              return;
            }
            if (f.password.length < 8) {
              setErr(t('auth.passwordHint'));
              setShake((n) => n + 1);
              return;
            }
            if (f.password !== f.confirm) {
              setErr(t('auth.passwordMismatch'));
              setShake((n) => n + 1);
              return;
            }
            if (!terms) {
              setErr(t('err.terms_required'));
              setShake((n) => n + 1);
              return;
            }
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
            icon="chat"
            type="email"
            label={t('auth.emailOptional')}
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
          <p className="al-banner ok">
            {t('auth.codeSent')} {dev && <span>(dev : {dev})</span>}
          </p>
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
        </form>
      )}
      <p className="al-foot">
        {t('auth.haveAccountShort')} <Link href="/fr/connexion">{t('auth.loginShort')}</Link>
      </p>
    </AuthShell>
  );
}
