'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon, type IconName } from '@plateforme/ui';
import { formatDate, formatMoney } from '@plateforme/shared';
import { AuthGate } from '../../../components/auth-gate';
import { BlockedDates } from '../../../components/blocked-dates';
import { ErrorBox } from '../../../components/form';
import { PageHeader } from '../../../components/page-header';
import { Panel, Pill, chipBtn, chipBtnDanger } from '../../../components/panel';
import { StayRequests } from '../../../components/stay-requests';
import { api, errMsg } from '../../../lib/api';
import { t } from '../../../lib/i18n';

const ACTIONS: Record<string, [string, string][]> = {
  published: [
    ['confirm-availability', 'dash.confirm'],
    ['mark-rented', 'dash.rented'],
    ['pause', 'dash.pause'],
  ],
  paused: [['reactivate', 'dash.reactivate']],
  expired: [['reactivate', 'dash.reactivate']],
};
const TONE: Record<string, 'ok' | 'warn' | 'bad' | 'mute'> = {
  published: 'ok',
  pending_review: 'warn',
  draft: 'mute',
  paused: 'mute',
  expired: 'mute',
  rented: 'ok',
  rejected: 'bad',
  hidden: 'bad',
};
const FILTERS = [
  '',
  'published',
  'pending_review',
  'draft',
  'paused',
  'expired',
  'rented',
  'rejected',
];
const PROMO_TONE: Record<string, 'ok' | 'warn' | 'bad' | 'mute'> = {
  active: 'ok',
  suspended: 'warn',
  scheduled: 'warn',
  completed: 'mute',
  cancelled: 'mute',
};

function Stat({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-white p-4 shadow-card">
      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand to-[#14664f] text-white">
        <Icon name={icon} size={20} />
      </span>
      <div className="min-w-0">
        <p className="text-2xl font-extrabold leading-none">{value}</p>
        <p className="mt-1 truncate text-xs text-muted">{label}</p>
      </div>
    </div>
  );
}

/** Mes annonces : indicateurs, demandes reçues, filtres en pastilles, cartes d'annonces, promotions et paiements. */
function Dashboard() {
  const [stats, setStats] = useState<any>(null);
  const [listings, setListings] = useState<any[]>([]);
  const [filter, setFilter] = useState('');
  const [promos, setPromos] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [visits, setVisits] = useState<any>({ received: [] });
  const [err, setErr] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ id: string; stats: any } | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, l, p, o, v] = await Promise.all([
        api('/me/dashboard'),
        api(`/me/listings${filter ? `?status=${filter}` : ''}`),
        api('/me/promotions'),
        api('/me/orders'),
        api('/me/visit-requests'),
      ]);
      setStats(s);
      setListings(l);
      setPromos(p);
      setOrders(o);
      setVisits(v);
    } catch (e) {
      setErr(errMsg(e));
    }
  }, [filter]);
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, a: string) => {
    setErr(null);
    try {
      await api(`/listings/${id}/${a}`, { body: {} });
      await load();
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  return (
    <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
      <PageHeader
        title={t('profile.myListings')}
        backHref="/fr/profil"
        right={
          <Link
            href="/fr/publier"
            aria-label={t('dash.newListing')}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-fg shadow-card"
          >
            <Icon name="plus" />
          </Link>
        }
      />
      <ErrorBox message={err} />

      {stats && (
        <div className="mb-5 grid grid-cols-2 gap-3">
          <Stat icon="home" value={stats.active} label={t('dash.stat.active')} />
          <Stat icon="search" value={stats.views} label={t('dash.views')} />
          <Stat icon="chat" value={stats.contacts} label={t('dash.contacts')} />
          <Stat icon="heart" value={stats.favorites} label={t('dash.favorites')} />
        </div>
      )}

      <div className="mb-5">
        <StayRequests role="owner" />
      </div>

      {visits.received.length > 0 && (
        <Panel title={t('dash.visitsTitle')}>
          <ul className="flex flex-col gap-3">
            {visits.received.map((v: any) => (
              <li key={v._id} className="border-b border-brand/10 pb-3 last:border-b-0 last:pb-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-bold">
                    {v.slots
                      .map((s: string) =>
                        new Date(s).toLocaleString('fr-FR', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        }),
                      )
                      .join(' · ')}
                  </span>
                  <Pill
                    tone={v.status === 'accepted' ? 'ok' : v.status === 'pending' ? 'warn' : 'mute'}
                  >
                    {t(`visit.${v.status}`)}
                  </Pill>
                </div>
                {v.status === 'pending' && (
                  <div className="mt-2 flex gap-2">
                    <button
                      className="inline-flex min-h-[40px] items-center rounded-full bg-gradient-to-br from-brand to-[#14664f] px-5 text-sm font-bold text-white"
                      onClick={async () => {
                        await api(`/visit-requests/${v._id}`, {
                          method: 'PATCH',
                          body: { action: 'accept', slot: v.slots[0] },
                        });
                        await load();
                      }}
                    >
                      {t('visit.accept')}
                    </button>
                    <button
                      className={chipBtn}
                      onClick={async () => {
                        await api(`/visit-requests/${v._id}`, {
                          method: 'PATCH',
                          body: { action: 'decline' },
                        });
                        await load();
                      }}
                    >
                      {t('visit.decline')}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <nav
        aria-label={t('dash.filter')}
        className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4"
      >
        {FILTERS.map((s) => (
          <button
            key={s || 'all'}
            onClick={() => setFilter(s)}
            aria-pressed={filter === s}
            className={`min-h-[44px] shrink-0 rounded-full px-5 text-sm font-bold ${filter === s ? 'bg-brand text-brand-fg' : 'bg-white text-ink shadow-card'}`}
          >
            {s ? t(`status.${s}`) : t('dash.f.all')}
          </button>
        ))}
      </nav>

      {listings.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-12 text-center text-muted">
          <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-chip text-brand">
            <Icon name="home" size={34} />
          </span>
          <p>{t('dash.noListings')}</p>
          <Link
            href="/fr/publier"
            className="inline-flex min-h-[48px] items-center rounded-full bg-gradient-to-br from-brand to-[#14664f] px-6 font-bold text-white shadow-card"
          >
            {t('nav.publish')}
          </Link>
        </div>
      )}

      <ul className="flex flex-col gap-4">
        {listings.map((l) => (
          <li key={l.id} className="rounded-3xl bg-white p-4 shadow-card">
            <div className="flex gap-3">
              {l.thumb ? (
                <img
                  src={l.thumb}
                  alt=""
                  loading="lazy"
                  className="h-20 w-24 shrink-0 rounded-2xl bg-line object-cover"
                />
              ) : (
                <span className="inline-flex h-20 w-24 shrink-0 items-center justify-center rounded-2xl bg-chip text-brand">
                  <Icon name="home" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <Link
                  href={`/fr/annonce/${l.ref}`}
                  className="line-clamp-2 font-extrabold leading-snug"
                >
                  {l.title}
                </Link>
                <p className="mt-0.5 text-base font-extrabold text-brand">
                  {l.category === 'short_stay' && (
                    <span className="text-xs font-normal text-muted">{t('stay.from')} </span>
                  )}
                  {formatMoney(l.price)}
                  <span className="text-xs font-normal text-muted">
                    {' '}
                    {l.category === 'short_stay' ? t('stay.perDay') : '/ mois'}
                  </span>
                </p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Pill tone={TONE[l.status] ?? 'mute'}>{t(`status.${l.status}`)}</Pill>
              {l.openReports > 0 && <Pill tone="bad">{t('dash.underReview')}</Pill>}
              <span className="text-xs text-muted">
                {t('dash.views')} {l.counters?.views ?? 0} · {t('dash.contacts')}{' '}
                {l.counters?.contacts ?? 0}
                {l.expiresAt && l.status === 'published'
                  ? ` · ${t('dash.expires', { date: formatDate(new Date(l.expiresAt)) })}`
                  : ''}
              </span>
            </div>
            {l.rejectedReason && (
              <p className="mt-2 rounded-2xl bg-red-50 px-3 py-2 text-sm text-red-700">
                {l.rejectedReason}
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {(ACTIONS[l.status] ?? []).map(([a, k]) => (
                <button key={a} className={chipBtn} onClick={() => act(l.id, a)}>
                  {t(k)}
                </button>
              ))}
              {['draft', 'rejected'].includes(l.status) && (
                <Link href="/fr/publier" className={chipBtn}>
                  {t('dash.edit')}
                </Link>
              )}
              {l.status === 'published' && (
                <Link href={`/fr/booster/${l.id}`} className={chipBtn}>
                  {t('dash.boost')}
                </Link>
              )}
              {l.status === 'published' && (
                <Link href={`/fr/partage/${l.id}`} className={chipBtn}>
                  {t('actions.share')}
                </Link>
              )}
              <button
                className={chipBtn}
                onClick={async () =>
                  setDetail(
                    detail?.id === l.id
                      ? null
                      : { id: l.id, stats: await api(`/me/listings/${l.id}/stats`) },
                  )
                }
              >
                {detail?.id === l.id ? t('dash.hideStats') : t('dash.stats')}
              </button>
              {!['removed', 'rented'].includes(l.status) && (
                <button
                  className={chipBtnDanger}
                  onClick={() => confirm(t('dash.confirmRemove')) && act(l.id, 'remove')}
                >
                  {t('dash.remove')}
                </button>
              )}
            </div>

            {l.category === 'short_stay' &&
              ['published', 'paused', 'expired'].includes(l.status) && (
                <BlockedDates id={l.id} initial={l.stay?.blockedDates ?? []} />
              )}

            {detail && detail.id === l.id && (
              <div className="mt-3 rounded-2xl bg-chip p-3">
                <p className="text-sm font-bold">
                  {t('dash.views')} {detail.stats.views} · {t('dash.contacts')}{' '}
                  {detail.stats.contacts} · {t('dash.favorites')} {detail.stats.favorites}
                </p>
                <p className="text-xs text-muted">
                  {Object.entries(detail.stats.byChannel)
                    .map(([c, n]) => `${t(`channel.${c}`)} : ${n}`)
                    .join(' · ')}
                </p>
                <div
                  className="mt-2 flex h-16 items-end gap-1"
                  aria-label={t('dash.contactsPerDay')}
                >
                  {detail.stats.daily.map((x: any) => (
                    <div
                      key={x.day}
                      title={`${x.day} : ${x.contacts}`}
                      className="w-4 rounded-t bg-brand"
                      style={{ height: 8 + x.contacts * 12 }}
                    />
                  ))}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      <section className="mt-6" aria-labelledby="pro">
        <h2 id="pro" className="mb-3 text-lg font-extrabold">
          {t('dash.promotions')}
        </h2>
        <Link
          href="/fr/booster/profil?target=profile"
          className="mb-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-brand shadow-card"
        >
          <Icon name="bolt" size={18} /> {t('dash.boostProfile')}
        </Link>
        {promos.length === 0 && <p className="text-sm text-muted">{t('dash.noPromos')}</p>}
        <ul className="flex flex-col gap-3">
          {promos.map((p) => (
            <li key={p.id} className="rounded-3xl bg-white p-4 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <p className="font-extrabold">
                  {p.product}{' '}
                  <span className="font-normal text-muted">
                    — {p.listing ? p.listing.title : t('dash.profile')}
                  </span>
                </p>
                <Pill tone={PROMO_TONE[p.status] ?? 'mute'}>{t(`promo.${p.status}`)}</Pill>
              </div>
              <p className="mt-1 text-xs text-muted">
                {p.endsAt && `${t('dash.until', { date: formatDate(new Date(p.endsAt)) })} · `}
                {t('promo.impressions')} {p.stats.impressions} · {t('promo.clicks')}{' '}
                {p.stats.clicks} · {t('dash.contacts')} {p.stats.contacts} · {t('promo.cpc')}{' '}
                {p.costPerContact ? formatMoney(p.costPerContact) : '—'}
              </p>
              {p.during && (
                <p className="text-xs text-muted">
                  {t('promo.compare', { b: p.before?.contacts ?? 0, d: p.during.contacts })}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6" aria-labelledby="pay">
        <h2 id="pay" className="mb-3 text-lg font-extrabold">
          {t('dash.payments')}
        </h2>
        {orders.length === 0 && <p className="text-sm text-muted">{t('dash.noOrders')}</p>}
        <ul className="flex flex-col gap-3">
          {orders.map((o) => (
            <li
              key={o._id}
              className="flex items-center justify-between gap-3 rounded-3xl bg-white p-4 shadow-card"
            >
              <div className="min-w-0">
                <p className="font-extrabold">
                  {formatMoney(o.amount)}{' '}
                  <span className="text-xs font-normal text-muted">{o.ref}</span>
                </p>
                {o.receiptNumber && (
                  <Link
                    className="text-sm font-bold text-brand underline"
                    href={`/fr/recu/${o._id}`}
                  >
                    {t('dash.receipt')} {o.receiptNumber}
                  </Link>
                )}
              </div>
              <Pill tone={o.status === 'paid' ? 'ok' : o.status === 'pending' ? 'warn' : 'mute'}>
                {t(`order.${o.status}`)}
              </Pill>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
export default function Page() {
  return (
    <AuthGate>
      <Dashboard />
    </AuthGate>
  );
}
