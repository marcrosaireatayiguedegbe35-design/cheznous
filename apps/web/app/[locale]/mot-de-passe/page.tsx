'use client';
import { useState } from 'react';
import { Button } from '@plateforme/ui';
import { ErrorBox, Field, TextInput } from '../../../components/form';
import { api, errMsg } from '../../../lib/api';
import { t } from '../../../lib/i18n';

export default function ResetPage() {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold">{t('auth.forgot')}</h1>
      <Field label={t('auth.phone')}>
        <TextInput inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <Button
        variant="secondary"
        onClick={async () => {
          setErr(null);
          try {
            const r = await api('/auth/password/reset-request', { body: { phone } });
            setSent(r.devCode ?? '');
          } catch (x) {
            setErr(errMsg(x));
          }
        }}
      >
        {t('auth.sendCode')}
      </Button>
      {sent !== null && (
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            try {
              await api('/auth/password/reset', { body: { phone, code, password } });
              setOk(true);
            } catch (x) {
              setErr(errMsg(x));
            }
          }}
        >
          <p className="text-sm text-muted">
            {t('auth.codeSent')} {sent && `(dev : ${sent})`}
          </p>
          <Field label={t('auth.code')}>
            <TextInput
              required
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </Field>
          <Field label={t('auth.newPassword')}>
            <TextInput
              required
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Button type="submit">{t('auth.reset')}</Button>
        </form>
      )}
      <ErrorBox message={err} />
      {ok && (
        <p role="status" className="rounded-2xl bg-brand-soft px-4 py-3">
          {t('auth.resetDone')}
        </p>
      )}
    </main>
  );
}
