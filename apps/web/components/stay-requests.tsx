'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@plateforme/ui';
import { formatDate, formatMoney } from '@plateforme/shared';
import { api, errMsg } from '../lib/api';
import { t } from '../lib/i18n';
import { rateHours, rateTitle } from '../lib/stay';
import { ErrorBox } from './form';
import { Pill, chipBtn, chipBtnDanger } from './panel';

const d = (s: string) => formatDate(new Date(`${s}T00:00:00Z`));
const TONE: Record<string, 'ok' | 'warn' | 'bad' | 'mute'> = {
  pending: 'warn',
  accepted: 'ok',
  declined: 'bad',
  expired: 'mute',
  cancelled: 'mute',
};

function Row({ r, role, onChange }: { r: any; role: 'guest' | 'owner'; onChange: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const act = async (action: string, reason?: string) => {
    setErr(null);
    try {
      await api(`/stay-requests/${r.id}`, { method: 'PATCH', body: { action, reason } });
      onChange();
    } catch (e) {
      setErr(errMsg(e));
      onChange();
    }
  };
  const phone = r.counterpart?.phone as string | undefined;
  return (
    <li className="rounded-3xl bg-white p-4 shadow-card">
      <div className="flex items-start gap-3">
        {r.listing?.thumb ? (
          <img
            src={r.listing.thumb}
            alt=""
            loading="lazy"
            className="h-16 w-20 shrink-0 rounded-2xl bg-line object-cover"
          />
        ) : (
          <span className="inline-flex h-16 w-20 shrink-0 items-center justify-center rounded-2xl bg-chip text-brand">
            <Icon name="sofa" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {r.listing && (
            <Link href={`/fr/annonce/${r.listing.ref}`} className="line-clamp-1 font-extrabold">
              {r.listing.title}
            </Link>
          )}
          <p className="text-sm">
            {rateTitle(r.rate)} {rateHours(r.rate) && `(${rateHours(r.rate)})`}
          </p>
          <p className="text-sm text-muted">
            {t('stay.book.summary', { start: d(r.startDate), end: d(r.endDate) })}
          </p>
        </div>
        <Pill tone={TONE[r.status] ?? 'mute'}>{t(`stay.status.${r.status}`)}</Pill>
      </div>
      <p className="mt-2 text-sm text-muted">
        {t('stay.book.total')} : <b className="text-ink">{formatMoney(r.total)}</b>
        {r.guests ? ` · ${t('stay.req.guests', { n: r.guests })}` : ''}
        {r.counterpart?.name ? ` · ${r.counterpart.name}` : ''}
      </p>
      {r.message && <p className="mt-1 text-sm italic">« {r.message} »</p>}
      {r.declineReason && <p className="mt-1 text-sm text-muted">{r.declineReason}</p>}
      {r.status === 'pending' && (
        <p className="mt-1 text-xs text-muted">
          {t('stay.req.expires', { date: new Date(r.expiresAt).toLocaleString('fr-FR') })}
        </p>
      )}
      {r.status === 'accepted' && (
        <p className="mt-3 rounded-2xl bg-brand-soft px-3 py-2 text-sm">
          {t('stay.req.contact')} : <strong>{phone}</strong>{' '}
          {phone && (
            <a
              className="font-bold text-brand underline"
              href={`https://wa.me/${phone.replace('+', '')}`}
              target="_blank"
              rel="noopener"
            >
              {t('stay.req.whatsapp')}
            </a>
          )}
        </p>
      )}
      <ErrorBox message={err} />
      <div className="mt-3 flex flex-wrap gap-2">
        {role === 'owner' && r.status === 'pending' && (
          <>
            <button
              className="inline-flex min-h-[40px] items-center rounded-full bg-gradient-to-br from-brand to-[#14664f] px-5 text-sm font-bold text-white"
              onClick={() => act('accept')}
            >
              {t('stay.req.accept')}
            </button>
            <button
              className={chipBtn}
              onClick={() => act('decline', prompt(t('stay.req.declineReason')) || undefined)}
            >
              {t('stay.req.decline')}
            </button>
          </>
        )}
        {role === 'guest' && ['pending', 'accepted'].includes(r.status) && (
          <button
            className={chipBtnDanger}
            onClick={() => confirm(t('stay.req.confirmCancel')) && act('cancel')}
          >
            {t('stay.req.cancel')}
          </button>
        )}
      </div>
    </li>
  );
}

/** Demandes reçues (hôte) ou envoyées (visiteur). `bare` : sans titre de section (utilisé dans un onglet). */
export function StayRequests({ role, bare }: { role: 'guest' | 'owner'; bare?: boolean }) {
  const [data, setData] = useState<{ sent: any[]; received: any[] } | null>(null);
  const load = useCallback(async () => setData(await api('/me/stay-requests')), []);
  useEffect(() => {
    void load();
  }, [load]);
  const list = role === 'owner' ? data?.received : data?.sent;
  if (!data) return null;
  if (role === 'owner' && list!.length === 0) return null;
  return (
    <section aria-labelledby={`stay-${role}`}>
      {!bare && (
        <h2 id={`stay-${role}`} className="mb-3 text-lg font-extrabold">
          {role === 'owner' ? t('stay.req.received') : t('stay.req.sent')}
        </h2>
      )}
      {list!.length === 0 && <p className="py-8 text-center text-muted">{t('stay.req.none')}</p>}
      <ul className="flex flex-col gap-3">
        {list!.map((r) => (
          <Row key={r.id} r={r} role={role} onChange={load} />
        ))}
      </ul>
    </section>
  );
}
