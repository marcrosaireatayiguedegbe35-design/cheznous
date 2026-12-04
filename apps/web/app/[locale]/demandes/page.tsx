'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from '../../../components/auth-gate';
import { PageHeader } from '../../../components/page-header';
import { Pill, chipBtn } from '../../../components/panel';
import { StayRequests } from '../../../components/stay-requests';
import { api } from '../../../lib/api';
import { t } from '../../../lib/i18n';

const ANSWERS = ['visited_accurate', 'visited_inaccurate', 'rented', 'suspected_scam'];
const TABS = ['stays', 'contacts', 'visits', 'reports'] as const;
type Tab = (typeof TABS)[number];
const VT: Record<string, 'ok' | 'warn' | 'bad' | 'mute'> = {
  pending: 'warn',
  accepted: 'ok',
  declined: 'bad',
  countered: 'warn',
};

/** Mes demandes : réservations, contacts, visites, signalements — un onglet par type. */
function Inquiries() {
  const [tab, setTab] = useState<Tab>('stays');
  const [contacts, setContacts] = useState<any[]>([]);
  const [visits, setVisits] = useState<any>({ sent: [] });
  const [reports, setReports] = useState<any[]>([]);
  const load = useCallback(async () => {
    const [c, v, r] = await Promise.all([
      api('/me/contacts'),
      api('/me/visit-requests'),
      api('/me/reports'),
    ]);
    setContacts(c);
    setVisits(v);
    setReports(r);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    // Lien reçu par notification : /fr/demandes?followup=… ouvre l'onglet Contacts
    if (new URLSearchParams(window.location.search).get('followup')) setTab('contacts');
  }, []);
  const box = 'rounded-3xl bg-white p-4 shadow-card';
  const empty = <p className="py-10 text-center text-muted">{t('inq.empty')}</p>;
  return (
    <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
      <PageHeader title={t('inquiries.title')} backHref="/fr/profil" />
      <div role="tablist" className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`min-h-[44px] shrink-0 rounded-full px-5 text-sm font-bold ${tab === k ? 'bg-brand text-brand-fg' : 'bg-white text-ink shadow-card'}`}
          >
            {t(`inq.tab.${k}`)}
          </button>
        ))}
      </div>

      {tab === 'stays' && <StayRequests role="guest" bare />}

      {tab === 'contacts' &&
        (contacts.length === 0 ? (
          empty
        ) : (
          <ul className="flex flex-col gap-3">
            {contacts.map((c) => (
              <li key={c.id} className={box}>
                <div className="flex items-start gap-3">
                  {c.listing?.thumb && (
                    <img
                      src={c.listing.thumb}
                      alt=""
                      loading="lazy"
                      className="h-16 w-20 shrink-0 rounded-2xl bg-line object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    {c.listing ? (
                      <Link
                        className="line-clamp-1 font-extrabold"
                        href={`/fr/annonce/${c.listing.ref}`}
                      >
                        {c.listing.title}
                      </Link>
                    ) : (
                      '—'
                    )}
                    <p className="text-sm text-muted">
                      {t(`channel.${c.channel}`)} · {new Date(c.at).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  {c.followupAnswer && <Pill tone="ok">{t(`followup.${c.followupAnswer}`)}</Pill>}
                </div>
                {c.followupSent && !c.followupAnswer && (
                  <div className="mt-3">
                    <p className="text-sm font-bold">{t('seeker.followup')}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {ANSWERS.map((a) => (
                        <button
                          key={a}
                          className={chipBtn}
                          onClick={async () => {
                            await api(`/followups/${c.id}/answer`, { body: { answer: a } });
                            await load();
                          }}
                        >
                          {t(`followup.${a}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ))}

      {tab === 'visits' &&
        (visits.sent.length === 0 ? (
          empty
        ) : (
          <ul className="flex flex-col gap-3">
            {visits.sent.map((v: any) => (
              <li key={v._id} className={box}>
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
                  <Pill tone={VT[v.status] ?? 'mute'}>{t(`visit.${v.status}`)}</Pill>
                </div>
                {v.counterSlot && (
                  <p className="mt-1 text-sm text-muted">
                    {t('visit.counter')}{' '}
                    {new Date(v.counterSlot).toLocaleString('fr-FR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ))}

      {tab === 'reports' &&
        (reports.length === 0 ? (
          empty
        ) : (
          <ul className="flex flex-col gap-3">
            {reports.map((r) => (
              <li key={r._id} className={`${box} flex items-center justify-between gap-3`}>
                <span className="font-bold">{t(`report.reason.${r.reason}`)}</span>
                <Pill tone={r.status === 'open' ? 'warn' : 'ok'}>
                  {r.status === 'open' ? t('report.open') : t('report.resolved')}
                </Pill>
              </li>
            ))}
          </ul>
        ))}
    </main>
  );
}
export default function Page() {
  return (
    <AuthGate>
      <Inquiries />
    </AuthGate>
  );
}
