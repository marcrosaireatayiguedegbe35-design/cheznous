'use client';
import { useEffect, useState } from 'react';
import { Button } from '@plateforme/ui';
import { AuthGate } from '../../../../components/auth-gate';
import { ErrorBox } from '../../../../components/form';
import { api, errMsg } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';

const NETWORKS = ['whatsapp', 'facebook', 'tiktok', 'sms'];

function Share({ id }: { id: string }) {
  const [kit, setKit] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState('');
  useEffect(() => {
    api(`/listings/${id}/share-kit`, { body: {} })
      .then(setKit)
      .catch((e) => setErr(errMsg(e)));
  }, [id]);
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('share.title')}</h1>
      <ErrorBox message={err} />
      {kit && (
        <>
          <section aria-labelledby="vis">
            <h2 id="vis" className="mb-2 text-xl font-semibold">
              {t('share.visuals')}
            </h2>
            <ul className="grid gap-4 sm:grid-cols-3">
              {kit.visuals.map((v: any) => (
                <li key={v.format} className="flex flex-col gap-2">
                  <img
                    src={v.url}
                    alt={t(`share.format.${v.format}`)}
                    loading="lazy"
                    className="w-full rounded-2xl border border-line bg-white"
                  />
                  <a
                    className="inline-flex min-h-touch items-center justify-center rounded-2xl border border-line bg-white"
                    href={v.url}
                    download={`${id}-${v.format}.png`}
                  >
                    {t('share.download')} ({t(`share.format.${v.format}`)})
                  </a>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="txt" className="flex flex-col gap-3">
            <h2 id="txt" className="text-xl font-semibold">
              {t('share.texts')}
            </h2>
            {NETWORKS.map((n) => (
              <div key={n} className="rounded-2xl bg-white shadow-card p-3">
                <p className="font-medium">{t(`share.net.${n}`)}</p>
                <p className="whitespace-pre-line text-sm">{kit.texts[n]}</p>
                <p className="text-sm text-muted">{kit.links[n]}</p>
                <div className="mt-2 flex gap-2">
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      await navigator.clipboard?.writeText(kit.texts[n]);
                      setCopied(n);
                    }}
                  >
                    {copied === n ? t('share.copied') : t('share.copy')}
                  </Button>
                  {typeof navigator !== 'undefined' && 'share' in navigator && (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        navigator.share({ text: kit.texts[n], url: kit.links[n] }).catch(() => {})
                      }
                    >
                      {t('actions.share')}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
export default function Page({ params }: { params: { id: string } }) {
  return (
    <AuthGate>
      <Share id={params.id} />
    </AuthGate>
  );
}
