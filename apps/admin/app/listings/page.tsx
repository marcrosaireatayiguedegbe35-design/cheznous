'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { Chip, Err, Ok, PageHeader, Panel } from '../../components/shell';

const STATUS: Record<string, ['ok' | 'warn' | 'bad' | 'info' | 'mute', string]> = {
  published: ['ok', 'Publiée'],
  pending_review: ['warn', 'À valider'],
  draft: ['mute', 'Brouillon'],
  paused: ['mute', 'En pause'],
  expired: ['mute', 'Expirée'],
  hidden: ['bad', 'Masquée'],
  rented: ['info', 'Louée'],
  rejected: ['bad', 'Refusée'],
  removed: ['bad', 'Retirée'],
};

export default function Listings() {
  const [rows, setRows] = useState<any[]>([]);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const load = useCallback(
    () =>
      api(`/admin/listings?status=${status}&q=${encodeURIComponent(q)}`)
        .then(setRows)
        .catch((e) => setErr(errMsg(e))),
    [status, q],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const bulk = async (action: string) => {
    setErr(null);
    setOk(null);
    try {
      const r = await api('/admin/listings/bulk', { body: { ids: [...sel], action } });
      setOk(`${r.updated} annonce(s) modifiée(s)`);
      setSel(new Set());
      await load();
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  return (
    <>
      <PageHeader icon="list" title="Annonces" subtitle="Recherche, filtres et actions groupées." />
      <Err m={err} />
      <Ok m={ok} />
      <Panel
        icon="list"
        title={`Annonces (${rows.length})`}
        actions={
          <div className="toolbar">
            <input
              placeholder="Référence ou titre"
              aria-label="Recherche"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select aria-label="Statut" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Tous les statuts</option>
              {Object.entries(STATUS).map(([k, [, l]]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        }
      >
        <div className="toolbar" style={{ marginBottom: '.8rem' }}>
          <button className="small primary" disabled={!sel.size} onClick={() => bulk('approve')}>
            Approuver
          </button>
          <button className="small" disabled={!sel.size} onClick={() => bulk('hide')}>
            Masquer
          </button>
          <button
            className="small danger"
            disabled={!sel.size}
            onClick={() => confirm('Retirer ces annonces ?') && bulk('remove')}
          >
            Retirer
          </button>
          <span className="muted" style={{ fontSize: '.85rem' }}>
            {sel.size} sélectionnée(s)
          </span>
        </div>
        <div className="table-wrap">
          <table className="t2">
            <thead>
              <tr>
                <th />
                <th />
                <th>Réf.</th>
                <th>Titre</th>
                <th>Statut</th>
                <th className="n">Prix</th>
                <th className="n">Signalements</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((l) => {
                const [tone, label] = STATUS[l.status] ?? ['mute', l.status];
                return (
                  <tr key={l.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Sélectionner ${l.ref}`}
                        checked={sel.has(l.id)}
                        onChange={(e) => {
                          const n = new Set(sel);
                          if (e.target.checked) n.add(l.id);
                          else n.delete(l.id);
                          setSel(n);
                        }}
                      />
                    </td>
                    <td className="thumb-cell">
                      {l.thumb ? (
                        <img className="thumb" src={l.thumb} alt="" loading="lazy" />
                      ) : (
                        <div className="thumb-ph">—</div>
                      )}
                    </td>
                    <td className="mono">{l.ref}</td>
                    <td>
                      <Link
                        href={`/listings/${l.id}`}
                        style={{ fontWeight: 700, textDecoration: 'none' }}
                      >
                        {l.title}
                      </Link>
                      <div className="muted" style={{ fontSize: '.78rem' }}>
                        {l.city} · {l.ownerKind ?? '—'}
                      </div>
                    </td>
                    <td>
                      <Chip tone={tone}>{label}</Chip>
                    </td>
                    <td className="n mono">{l.price?.toLocaleString('fr-FR')}</td>
                    <td className="n">
                      {l.openReports ? <Chip tone="bad">{l.openReports}</Chip> : 0}
                    </td>
                    <td>
                      <Link className="btn small" href={`/listings/${l.id}`}>
                        Voir la fiche
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && <p className="empty">Aucune annonce.</p>}
        </div>
      </Panel>
    </>
  );
}
