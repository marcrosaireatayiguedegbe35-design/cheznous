'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon, type IconName } from '@plateforme/ui';
import { AuthGate } from '../../../components/auth-gate';
import { PageHeader } from '../../../components/page-header';
import { chipBtn } from '../../../components/panel';
import { api } from '../../../lib/api';
import { t } from '../../../lib/i18n';

const ICONS: [string, IconName][] = [
  ['stay_', 'sofa'],
  ['visit_', 'pin'],
  ['payment_', 'bolt'],
  ['promotion_', 'bolt'],
  ['moderation', 'shield'],
  ['sanction', 'shield'],
  ['verification', 'shield'],
  ['listing_', 'home'],
  ['availability', 'bell'],
  ['followup', 'chat'],
  ['saved_search', 'search'],
  ['welcome', 'heart'],
];
const iconFor = (type: string): IconName => ICONS.find(([p]) => type.startsWith(p))?.[1] ?? 'bell';

function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return t('time.now');
  if (s < 3600) return t('time.min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('time.hour', { n: Math.floor(s / 3600) });
  return t('time.day', { n: Math.floor(s / 86400) });
}

/** Les relances « Toujours disponible ? » contiennent trois liens signés : on les affiche comme boutons. */
function actions(body: string): { label: string; url: string }[] {
  const out: { label: string; url: string }[] = [];
  const names: Record<string, string> = {
    Oui: t('notif.yes'),
    Louée: t('notif.rented'),
    Retirer: t('notif.remove'),
  };
  for (const m of body.matchAll(/(Oui|Louée|Retirer) : (https?:\/\/\S+)/g))
    out.push({ label: names[m[1]!] ?? m[1]!, url: m[2]! });
  return out;
}

function Notifs() {
  const [d, setD] = useState<any>({ items: [], unread: 0 });
  const load = useCallback(async () => setD(await api('/notifications')), []);
  useEffect(() => {
    void load();
  }, [load]);
  const read = async (id: string) => {
    await api(`/notifications/${id}/read`, { method: 'PATCH', body: {} });
    await load();
  };
  return (
    <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
      <PageHeader
        title={t('notifications.title')}
        backHref="/fr/profil"
        right={
          d.unread > 0 ? (
            <button
              type="button"
              className="inline-flex h-11 shrink-0 items-center rounded-2xl bg-white px-3 text-xs font-bold text-brand shadow-card"
              onClick={async () => {
                await api('/notifications/read-all', { body: {} });
                await load();
              }}
            >
              {t('notifications.markAll')}
            </button>
          ) : undefined
        }
      />
      {d.items.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted">
          <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-chip text-brand">
            <Icon name="bell" size={34} />
          </span>
          <p>{t('notifications.empty')}</p>
        </div>
      )}
      <ul className="flex flex-col gap-3">
        {d.items.map((n: any) => {
          const acts = actions(n.body ?? '');
          const text = acts.length ? '' : n.body;
          const inner = (
            <>
              <span
                className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${n.readAt ? 'bg-chip text-muted' : 'bg-gradient-to-br from-brand to-[#14664f] text-white'}`}
              >
                <Icon name={iconFor(n.type ?? '')} size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-2">
                  <span className="font-extrabold">{n.title}</span>
                  <span className="shrink-0 text-xs text-muted">{ago(n.createdAt)}</span>
                </span>
                {text && (
                  <span className="mt-0.5 block whitespace-pre-line break-words text-sm text-muted">
                    {text}
                  </span>
                )}
              </span>
              {!n.readAt && (
                <span
                  className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-accent"
                  aria-label="Non lue"
                />
              )}
            </>
          );
          return (
            <li
              key={n._id}
              className={`rounded-3xl bg-white p-4 shadow-card ${n.readAt ? '' : 'ring-1 ring-brand/20'}`}
            >
              {n.link && !acts.length ? (
                <Link
                  href={n.link}
                  onClick={() => !n.readAt && void read(n._id)}
                  className="flex gap-3"
                >
                  {inner}
                </Link>
              ) : (
                <div className="flex gap-3" onClick={() => !n.readAt && void read(n._id)}>
                  {inner}
                </div>
              )}
              {acts.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 pl-[3.75rem]">
                  {acts.map((a) => (
                    <a key={a.label} href={a.url} className={chipBtn}>
                      {a.label}
                    </a>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
export default function Page() {
  return (
    <AuthGate>
      <Notifs />
    </AuthGate>
  );
}
