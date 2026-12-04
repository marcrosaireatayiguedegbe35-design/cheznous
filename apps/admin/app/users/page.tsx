'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { Chip, Err, Ok, PageHeader, Panel, useStaff } from '../../components/shell';
import { can } from '../../lib/perms';

const STATUS: Record<string, ['ok' | 'warn' | 'bad' | 'mute', string]> = {
  active: ['ok', 'Actif'],
  pending: ['warn', 'En attente'],
  suspended: ['warn', 'Suspendu'],
  banned: ['bad', 'Banni'],
};

export default function Users() {
  const staff = useStaff();
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [doc, setDoc] = useState({ docType: 'CNI', last4: '' });
  const load = useCallback(
    () =>
      api(`/admin/users?q=${encodeURIComponent(q)}`)
        .then(setRows)
        .catch((e) => setErr(errMsg(e))),
    [q],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const open = async (id: string) => {
    setErr(null);
    try {
      setD(await api(`/admin/users/${id}`));
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    setErr(null);
    setOk(null);
    try {
      await fn();
      setOk(msg);
      await load();
      if (d) await open(d.user.id);
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  return (
    <>
      <PageHeader
        icon="users"
        title="Utilisateurs"
        subtitle="Comptes, vérifications d’identité et sanctions."
      />
      <Err m={err} />
      <Ok m={ok} />
      <Panel
        icon="users"
        title={`Comptes (${rows.length})`}
        actions={
          <div className="toolbar">
            <input
              placeholder="Téléphone ou nom"
              aria-label="Recherche"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        }
      >
        <div className="table-wrap">
          <table className="t2">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Téléphone</th>
                <th>Statut</th>
                <th>Profil</th>
                <th>Rôle interne</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const [tone, label] = STATUS[u.status] ?? ['mute', u.status];
                return (
                  <tr key={u.id}>
                    <td>{u.name}</td>
                    <td className="mono">{u.phone}</td>
                    <td>
                      <Chip tone={tone}>{label}</Chip>
                    </td>
                    <td>{u.profile?.kind ?? '—'}</td>
                    <td>{u.staffRole ?? '—'}</td>
                    <td>
                      <button className="small" onClick={() => open(u.id)}>
                        Ouvrir
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <p className="empty">Aucun compte.</p>}
        </div>
      </Panel>
      {d && (
        <Panel
          icon="shield"
          tone="gold"
          title={`${d.user.name} — ${d.user.phone}`}
          subtitle={`Statut : ${d.user.status}`}
        >
          <p>
            Identité :{' '}
            {d.user.identityVerifiedAt ? (
              <Chip tone="ok">
                vérifiée ({d.user.identity?.docType} …{d.user.identity?.last4})
              </Chip>
            ) : d.user.identityPending ? (
              <Chip tone="warn">demande en cours</Chip>
            ) : (
              <Chip tone="mute">non vérifiée</Chip>
            )}
          </p>
          <p>
            Annonces :{' '}
            {d.listings.length
              ? d.listings.map((l: any) => (
                  <Link key={l._id} href={`/listings/${l._id}`} style={{ marginRight: '.7rem' }}>
                    <span className="mono">{l.ref}</span> ({l.status})
                  </Link>
                ))
              : '—'}
          </p>
          <p>
            Signaux de fraude : {d.signals.map((s: any) => s.type).join(', ') || '—'} · Sanctions :{' '}
            {d.sanctions.map((s: any) => s.type).join(', ') || '—'}
          </p>
          {can(staff, 'sanction') && (
            <div className="row" style={{ margin: '.8rem 0' }}>
              <label>
                Motif de la sanction
                <input value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              {[
                ['warning', 'Avertir'],
                ['hide_listings', 'Masquer ses annonces'],
                ['suspend', 'Suspendre 7 j'],
                ['ban', 'Bannir'],
              ].map(([t, l]) => (
                <button
                  key={t}
                  className={t === 'ban' ? 'danger' : ''}
                  style={{ flex: '0 0 auto' }}
                  disabled={reason.length < 3}
                  onClick={() =>
                    (t === 'ban' && !confirm('Bannir ce compte et ce numéro ?')) ||
                    act(
                      () =>
                        api(`/admin/users/${d.user.id}/sanction`, {
                          body: { type: t, reason, days: t === 'suspend' ? 7 : undefined },
                        }),
                      'Sanction appliquée',
                    )
                  }
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          {can(staff, 'verification') && (
            <div className="msg info" style={{ marginTop: '.8rem' }}>
              <b>Vérification d’identité (niveau 2)</b>
              <p className="muted" style={{ margin: '.2rem 0' }}>
                Seuls le type de pièce et les 4 derniers caractères sont enregistrés. Aucune copie
                n’est conservée.
              </p>
              <div className="row">
                <label>
                  Type de pièce
                  <input
                    value={doc.docType}
                    onChange={(e) => setDoc({ ...doc, docType: e.target.value })}
                  />
                </label>
                <label>
                  4 derniers caractères
                  <input
                    maxLength={4}
                    value={doc.last4}
                    onChange={(e) => setDoc({ ...doc, last4: e.target.value })}
                  />
                </label>
                <button
                  className="primary"
                  style={{ flex: '0 0 auto' }}
                  disabled={doc.last4.length !== 4}
                  onClick={() =>
                    act(
                      () =>
                        api(`/admin/users/${d.user.id}/identity`, {
                          body: { result: 'verified', ...doc },
                        }),
                      'Identité vérifiée',
                    )
                  }
                >
                  Valider
                </button>
                <button
                  style={{ flex: '0 0 auto' }}
                  disabled={doc.last4.length !== 4}
                  onClick={() =>
                    act(
                      () =>
                        api(`/admin/users/${d.user.id}/identity`, {
                          body: { result: 'rejected', ...doc },
                        }),
                      'Vérification refusée',
                    )
                  }
                >
                  Refuser
                </button>
              </div>
            </div>
          )}
          {can(staff, '*') && (
            <label style={{ maxWidth: '20rem' }}>
              Rôle interne
              <select
                value={d.user.staffRole ?? ''}
                onChange={(e) =>
                  act(
                    () =>
                      api(`/admin/users/${d.user.id}/staff-role`, {
                        body: { role: e.target.value || null },
                      }),
                    'Rôle mis à jour',
                  )
                }
              >
                <option value="">Aucun</option>
                {['super_admin', 'moderator', 'support', 'finance', 'content_editor'].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          )}
        </Panel>
      )}
    </>
  );
}
