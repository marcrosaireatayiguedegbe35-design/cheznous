'use client';
import { useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { Err, PageHeader, Panel } from '../../components/shell';

export default function Audit() {
  const [rows, setRows] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api('/admin/audit')
      .then(setRows)
      .catch((e) => setErr(errMsg(e)));
  }, []);
  return (
    <>
      <PageHeader
        icon="clock"
        title="Journal d’audit"
        subtitle="Qui a fait quoi, quand, avec l’état avant et après."
      />
      <Err m={err} />
      <Panel icon="clock" title={`Actions sensibles (${rows.length})`}>
        <div className="table-wrap">
          <table className="t2">
            <thead>
              <tr>
                <th>Date</th>
                <th>Acteur</th>
                <th>Action</th>
                <th>Objet</th>
                <th>Avant → après</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r._id}>
                  <td>{new Date(r.at).toLocaleString('fr-FR')}</td>
                  <td className="mono">{String(r.actorId ?? '').slice(-6)}</td>
                  <td>{r.action}</td>
                  <td className="mono">
                    {r.entity}:{String(r.entityId).slice(-8)}
                  </td>
                  <td className="mono" style={{ fontSize: '.75rem' }}>
                    {JSON.stringify(r.before)} → {JSON.stringify(r.after)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="empty">Aucune action journalisée.</p>}
        </div>
      </Panel>
    </>
  );
}
