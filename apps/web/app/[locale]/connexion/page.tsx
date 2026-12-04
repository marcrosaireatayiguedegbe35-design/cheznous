'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@plateforme/ui';
import { ErrorBox, Field, TextInput } from '../../../components/form';
import { api, errMsg } from '../../../lib/api';
import { mergeFavs } from '../../../lib/favs';
import { t } from '../../../lib/i18n';
import { useSession } from '../../../lib/session';

export default function LoginPage() {
  const { refresh } = useSession();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [otpMode, setOtpMode] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const done = async () => {
    await mergeFavs();
    await refresh();
    const next = new URLSearchParams(location.search).get('next');
    location.href = next && next.startsWith('/') ? next : '/fr/tableau-de-bord';
  };
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold">{t('auth.login')}</h1>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setErr(null);
          try {
            if (otpMode) await api('/auth/otp/verify', { body: { phone, code, purpose: 'login' } });
            else await api('/auth/login', { body: { phone, password } });
            await done();
          } catch (x: any) {
            setErr(x.code === 'phone_not_verified' ? t('err.phone_not_verified') : errMsg(x));
          }
        }}
      >
        <Field label={t('auth.phone')} hint={t('auth.phoneHint')}>
          <TextInput
            required
            inputMode="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        {otpMode ? (
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={async () => {
                setErr(null);
                try {
                  const r = await api('/auth/otp/send', { body: { phone, purpose: 'login' } });
                  setSent(r.devCode ?? '');
                } catch (x) {
                  setErr(errMsg(x));
                }
              }}
            >
              {t('auth.sendCode')}
            </Button>
            {sent !== null && (
              <p role="status" className="text-sm text-muted">
                {t('auth.codeSent')} {sent && `(dev : ${sent})`}
              </p>
            )}
            <Field label={t('auth.code')}>
              <TextInput
                required
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </Field>
          </>
        ) : (
          <Field label={t('auth.password')}>
            <TextInput
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
        )}
        <ErrorBox message={err} />
        <Button type="submit">{t('auth.login')}</Button>
      </form>
      <button className="min-h-touch text-left underline" onClick={() => setOtpMode(!otpMode)}>
        {otpMode ? t('auth.usePassword') : t('auth.useOtp')}
      </button>
      <Link href="/fr/mot-de-passe" className="min-h-touch underline">
        {t('auth.forgot')}
      </Link>
      <Link href="/fr/inscription" className="min-h-touch underline">
        {t('auth.noAccount')}
      </Link>
    </main>
  );
}
