'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { Chip, Err, Ok, PageHeader, Panel, useStaff } from '../../components/shell';
import { can } from '../../lib/perms';

export default function Support() {
  const staff = useStaff();
  const [rows, setRows] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const load = useCallback(
    () =>
      api('/admin/support')
        .then(setRows)
        .catch((e) => setErr(errMsg(e))),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const open = rows.filter((r) => r.status === 'open').length;
  return (
    <>
      <PageHeader
        icon="chat"
        title="Support"
        subtitle="Messages envoyés depuis « Aide & Support »."
      />
      <Err m={err} />
      <Ok m={ok} />
      <Panel
        icon="chat"
        tone="sky"
        title={`Messages (${rows.length})`}
        subtitle={`${open} à traiter`}
      >
        <ul className="items">
          {rows.map((r) => (
            <li key={r.id} className="item">
              <div className="item-body">
                <h3>
                  {r.subject}{' '}
                  <Chip tone={r.status === 'open' ? 'warn' : 'ok'}>
                    {r.status === 'open' ? 'À traiter' : 'Traité'}
                  </Chip>
                </h3>
                <p>
                  {r.user ? `${r.user.name} · ${r.user.phone}` : 'Compte supprimé'} ·{' '}
                  {new Date(r.createdAt).toLocaleString('fr-FR', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </p>
                <p style={{ whiteSpace: 'pre-line', color: '#06193d' }}>{r.message}</p>
                {r.status === 'open' && can(staff, 'users') && (
                  <div className="item-actions">
                    <button
                      className="small primary"
                      onClick={async () => {
                        try {
                          await api(`/admin/support/${r.id}/resolve`, { body: {} });
                          setOk('Marqué comme traité');
                          await load();
                        } catch (e) {
                          setErr(errMsg(e));
                        }
                      }}
                    >
                      Marquer comme traité
                    </button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
        {rows.length === 0 && <p className="empty">Aucun message.</p>}
      </Panel>
    </>
  );
}
