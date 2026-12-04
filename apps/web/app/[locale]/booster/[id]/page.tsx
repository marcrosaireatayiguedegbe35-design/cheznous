'use client';
import { useEffect, useState } from 'react';
import { Button, Notice } from '@plateforme/ui';
import { formatMoney } from '@plateforme/shared';
import { AuthGate } from '../../../../components/auth-gate';
import { ErrorBox, Field, Select, TextInput } from '../../../../components/form';
import { api, errMsg } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';

type Phase = 'choose' | 'waiting' | 'done' | 'failed';

function Boost({ id }: { id: string }) {
  const isProfile = id === 'profil';
  const [products, setProducts] = useState<any[]>([]);
  const [code, setCode] = useState('');
  const [method, setMethod] = useState('mtn_momo');
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('choose');
  const [order, setOrder] = useState<any>(null);
  const [pay, setPay] = useState<any>(null);
  const [left, setLeft] = useState(0);
  const dev = typeof location !== 'undefined' && location.hostname === 'localhost';

  useEffect(() => {
    api<any[]>('/products').then((all) => {
      const list = all.filter((p) => (p.type === 'boost_profile') === isProfile);
      setProducts(list);
      setCode(list[0]?.code ?? '');
    });
  }, [isProfile]);

  // Écran d'attente : le service ne s'active qu'à la confirmation du prestataire (webhook), jamais à la redirection.
  useEffect(() => {
    if (phase !== 'waiting' || !pay) return;
    const iv = setInterval(async () => {
      setLeft(Math.max(0, Math.round((new Date(pay.expiresAt).getTime() - Date.now()) / 1000)));
      try {
        const s = await api(`/payments/${pay.paymentId}/status`);
        if (s.status === 'succeeded') setPhase('done');
        else if (s.status === 'failed') setPhase('failed');
        else if (new Date(pay.expiresAt) < new Date()) setPhase('failed');
      } catch {
        /* nouvel essai */
      }
    }, 3000);
    return () => clearInterval(iv);
  }, [phase, pay]);

  const product = products.find((p) => p.code === code);
  const start = async () => {
    setErr(null);
    try {
      const o =
        order ??
        (await api('/orders', {
          body: {
            productCode: code,
            targetType: isProfile ? 'profile' : 'listing',
            targetId: isProfile ? 'self' : id,
          },
        }));
      setOrder(o);
      const p = await api(`/orders/${o._id}/pay`, { body: { method, phone: phone || undefined } });
      setPay(p);
      setLeft(Math.round((new Date(p.expiresAt).getTime() - Date.now()) / 1000));
      setPhase('waiting');
    } catch (e: any) {
      setErr(e.code === 'not_boostable' ? t(`err.boost_${e.body?.reason}`) : errMsg(e));
    }
  };

  if (phase === 'done')
    return (
      <main className="mx-auto max-w-xl px-4 py-8">
        <h1 className="text-2xl font-bold">{t('boost.success')}</h1>
        <a className="underline" href="/fr/tableau-de-bord">
          {t('nav.dashboard')}
        </a>
      </main>
    );
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">
        {isProfile ? t('boost.titleProfile') : t('boost.title')}
      </h1>
      <Notice>{t('boost.rules')}</Notice>
      {phase === 'choose' && (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-medium">{t('boost.formula')}</legend>
            {products.map((p) => (
              <label
                key={p.code}
                className={`flex min-h-touch items-center gap-3 rounded-xl border p-3 ${code === p.code ? 'border-brand' : 'border-line'}`}
              >
                <input
                  type="radio"
                  name="p"
                  checked={code === p.code}
                  onChange={() => setCode(p.code)}
                />
                <span>
                  <strong>{p.name}</strong> — {p.durationDays} {t('boost.days')} —{' '}
                  {formatMoney(p.price)}
                  <br />
                  <span className="text-sm text-muted">{p.description}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <Field label={t('boost.method')}>
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              {['mtn_momo', 'moov_money', 'celtiis_cash', 'card'].map((m) => (
                <option key={m} value={m}>
                  {t(`method.${m}`)}
                </option>
              ))}
            </Select>
          </Field>
          {method !== 'card' && (
            <Field label={t('boost.payPhone')}>
              <TextInput inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
          )}
          {product && (
            <p className="text-lg font-semibold">
              {t('boost.total')} : {formatMoney(product.price)}
            </p>
          )}
          <ErrorBox message={err} />
          <Button onClick={start} disabled={!code}>
            {t('boost.pay')}
          </Button>
        </>
      )}
      {phase === 'waiting' && (
        <div className="flex flex-col gap-3" aria-live="polite">
          <p className="text-lg">{pay?.instructions ?? t('boost.waiting')}</p>
          <p className="text-muted">{t('boost.expiresIn', { s: left })}</p>
          <p className="text-sm text-muted">{t('boost.webhookNote')}</p>
          {dev && (
            <div className="rounded-2xl border border-dashed border-line p-3">
              <p className="text-sm">{t('boost.devTools')}</p>
              <Button
                variant="secondary"
                onClick={async () => {
                  await api(`/dev/payments/${pay.paymentId}/simulate`, {
                    body: { status: 'succeeded' },
                  });
                }}
              >
                {t('boost.simulateOk')}
              </Button>{' '}
              <Button
                variant="secondary"
                onClick={async () => {
                  await api(`/dev/payments/${pay.paymentId}/simulate`, {
                    body: { status: 'failed' },
                  });
                }}
              >
                {t('boost.simulateKo')}
              </Button>
            </div>
          )}
        </div>
      )}
      {phase === 'failed' && (
        <div className="flex flex-col gap-3">
          <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-red-800">
            {t('boost.failed')}
          </p>
          <Button
            onClick={() => {
              setPhase('choose');
            }}
          >
            {t('boost.retry')}
          </Button>
        </div>
      )}
    </main>
  );
}
export default function Page({ params }: { params: { id: string } }) {
  return (
    <AuthGate>
      <Boost id={params.id} />
    </AuthGate>
  );
}
