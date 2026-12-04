'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { Chip, Err, Ok, PageHeader, Panel } from '../../components/shell';

const PAY: Record<string, ['ok' | 'warn' | 'bad' | 'mute', string]> = {
  succeeded: ['ok', 'Réussi'],
  pending: ['warn', 'En attente'],
  failed: ['bad', 'Échoué'],
  refunded: ['mute', 'Remboursé'],
};

export default function Finance() {
  const [pays, setPays] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [rec, setRec] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [p, l, r, pr] = await Promise.all([
        api('/admin/payments'),
        api('/admin/ledger'),
        api('/admin/reconciliation'),
        api('/admin/products'),
      ]);
      setPays(p);
      setLedger(l);
      setRec(r);
      setProducts(pr);
    } catch (e) {
      setErr(errMsg(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const csv = async (path: string, name: string) => {
    const text = await api<string>(path);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = name;
    a.click();
  };
  return (
    <>
      <PageHeader
        icon="cash"
        title="Finance"
        subtitle="Paiements, ledger immuable, remboursements et tarifs."
        actions={
          <>
            <button
              className="small"
              onClick={() => csv('/admin/exports/payments.csv', 'paiements.csv')}
            >
              Export paiements (CSV)
            </button>
            <button
              className="small"
              onClick={() => csv('/admin/exports/ledger.csv', 'ledger.csv')}
            >
              Export ledger (CSV)
            </button>
          </>
        }
      />
      <Err m={err} />
      <Ok m={ok} />
      {rec && (
        <p className={`msg ${rec.ok ? 'ok' : 'err'}`} role="status">
          Réconciliation interne :{' '}
          {rec.ok
            ? 'ledger équilibré, paiements cohérents'
            : `ÉCART — ${JSON.stringify({ unbalanced: rec.unbalanced, missing: rec.missing, wrongAmount: rec.wrongAmount })}`}{' '}
          · débit <b className="mono">{rec.totals.debit}</b> / crédit{' '}
          <b className="mono">{rec.totals.credit}</b>
          <span className="muted" style={{ display: 'block', fontSize: '.8rem', fontWeight: 500 }}>
            {rec.providerCheck}
          </span>
        </p>
      )}
      <Panel icon="cash" tone="green" title={`Paiements (${pays.length})`}>
        <div className="table-wrap">
          <table className="t2">
            <thead>
              <tr>
                <th>Référence</th>
                <th>Reçu</th>
                <th>Moyen</th>
                <th className="n">Montant</th>
                <th>Statut</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pays.map((p) => {
                const [tone, label] = PAY[p.status] ?? ['mute', p.status];
                return (
                  <tr key={p._id}>
                    <td className="mono">{p.internalRef}</td>
                    <td>{p.order?.receiptNumber ?? p.order?.ref}</td>
                    <td>{p.method}</td>
                    <td className="n mono">{p.amount.toLocaleString('fr-FR')}</td>
                    <td>
                      <Chip tone={tone}>{label}</Chip>
                    </td>
                    <td>
                      {p.status === 'succeeded' && (
                        <button
                          className="small danger"
                          onClick={async () => {
                            const reason = prompt('Motif du remboursement ?');
                            if (!reason) return;
                            try {
                              await api(`/admin/payments/${p._id}/refund`, { body: { reason } });
                              setOk('Remboursement enregistré (écritures inverses)');
                              await load();
                            } catch (e) {
                              setErr(errMsg(e));
                            }
                          }}
                        >
                          Rembourser
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pays.length === 0 && <p className="empty">Aucun paiement.</p>}
        </div>
      </Panel>
      <Panel
        icon="clock"
        title="Ledger (écritures immuables)"
        subtitle="Les corrections passent par des écritures inverses."
      >
        <div className="table-wrap">
          <table className="t2">
            <thead>
              <tr>
                <th>Transaction</th>
                <th>Compte</th>
                <th className="n">Débit</th>
                <th className="n">Crédit</th>
                <th>Libellé</th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((e) => (
                <tr key={e._id}>
                  <td className="mono">{e.txnId}</td>
                  <td>{e.account}</td>
                  <td className="n mono">{e.debit || ''}</td>
                  <td className="n mono">{e.credit || ''}</td>
                  <td>{e.memo}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {ledger.length === 0 && <p className="empty">Aucune écriture.</p>}
        </div>
      </Panel>
      <Panel icon="list" tone="gold" title="Produits et tarifs">
        <div className="table-wrap">
          <table className="t2">
            <thead>
              <tr>
                <th>Code</th>
                <th>Nom</th>
                <th className="n">Prix (FCFA)</th>
                <th className="n">Durée (j)</th>
                <th>Actif</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p._id}>
                  <td className="mono">{p.code}</td>
                  <td>{p.name}</td>
                  <td className="n mono">{p.price.toLocaleString('fr-FR')}</td>
                  <td className="n">{p.durationDays}</td>
                  <td>
                    <Chip tone={p.active ? 'ok' : 'mute'}>{p.active ? 'oui' : 'non'}</Chip>
                  </td>
                  <td style={{ display: 'flex', gap: '.4rem' }}>
                    <button
                      className="small"
                      onClick={async () => {
                        const v = prompt('Nouveau prix (FCFA)', String(p.price));
                        if (!v) return;
                        try {
                          await api(`/admin/products/${p._id}`, {
                            method: 'PATCH',
                            body: { price: Number(v) },
                          });
                          await load();
                        } catch (e) {
                          setErr(errMsg(e));
                        }
                      }}
                    >
                      Modifier le prix
                    </button>
                    <button
                      className="small primary"
                      onClick={async () => {
                        await api(`/admin/products/${p._id}`, {
                          method: 'PATCH',
                          body: { active: !p.active },
                        });
                        await load();
                      }}
                    >
                      {p.active ? 'Désactiver' : 'Activer'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
