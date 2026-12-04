'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@plateforme/ui';
import { ErrorBox, Field, TextInput } from '../../../components/form';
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
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold">{t('auth.signup')}</h1>
      {step === 'form' ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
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
            }
          }}
        >
          <Field label={t('auth.name')}>
            <TextInput required autoComplete="name" value={f.name} onChange={set('name')} />
          </Field>
          <Field label={t('auth.phone')} hint={t('auth.phoneHint')}>
            <TextInput
              required
              inputMode="tel"
              autoComplete="tel"
              value={f.phone}
              onChange={set('phone')}
            />
          </Field>
          <Field label={t('auth.emailOptional')}>
            <TextInput type="email" autoComplete="email" value={f.email} onChange={set('email')} />
          </Field>
          <Field label={t('auth.password')} hint={t('auth.passwordHint')}>
            <TextInput
              required
              type="password"
              minLength={8}
              autoComplete="new-password"
              value={f.password}
              onChange={set('password')}
            />
          </Field>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5"
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
              required
            />
            <span>
              {t('auth.accept')}{' '}
              <Link className="underline" href="/fr/p/cgu">
                {t('auth.cgu')}
              </Link>{' '}
              {t('auth.and')}{' '}
              <Link className="underline" href="/fr/p/confidentialite">
                {t('auth.privacy')}
              </Link>
            </span>
          </label>
          <ErrorBox message={err} />
          <Button type="submit">{t('auth.createAccount')}</Button>
        </form>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            try {
              await api('/auth/otp/verify', { body: { phone: f.phone, code, purpose: 'signup' } });
              await mergeFavs();
              await refresh();
              location.href = '/fr/tableau-de-bord';
            } catch (x) {
              setErr(errMsg(x));
            }
          }}
        >
          <p>
            {t('auth.codeSent')} {dev && <span className="text-sm text-muted">(dev : {dev})</span>}
          </p>
          <Field label={t('auth.code')}>
            <TextInput
              required
              inputMode="numeric"
              maxLength={6}
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <ErrorBox message={err} />
          <Button type="submit">{t('auth.verify')}</Button>
        </form>
      )}
      <Link href="/fr/connexion" className="min-h-touch underline">
        {t('auth.haveAccount')}
      </Link>
    </main>
  );
}
