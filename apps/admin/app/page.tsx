'use client';
import { useEffect, useState } from 'react';
import { api, errMsg } from '../lib/api';
import { Chip, Err, Kpi, Panel, useStaff } from '../components/shell';
import { can } from '../lib/perms';

const NAMES: Record<string, string> = {
  'revenue:boost_listing': 'Boosts d’annonces',
  'revenue:boost_profile': 'Profils promus',
};

export default function Dashboard() {
  const me = useStaff();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [job, setJob] = useState<string | null>(null);
  useEffect(() => {
    api('/admin/dashboard')
      .then(setD)
      .catch((e) => setErr(errMsg(e)));
  }, []);
  const first = me?.name.split(' ')[0] ?? '';
  const maxN = Math.max(1, ...(d?.supply.byNeighborhood ?? []).map((n: any) => n.n));
  return (
    <>
      <header className="page-header welcome">
        <div className="wl-txt">
          <small>TABLEAU DE BORD</small>
          <h1>Bonjour, {first}</h1>
          <p>Vue d’ensemble de l’offre, de la demande et de la qualité.</p>
        </div>
        <div
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '.7rem' }}
        >
          <p className="wl-slogan">Des annonces vraies, à jour et conformes.</p>
          {can(me, '*') && (
            <button
              className="small"
              onClick={async () => {
                try {
                  setJob(JSON.stringify(await api('/admin/jobs/run', { body: {} })));
                } catch (e) {
                  setErr(errMsg(e));
                }
              }}
            >
              Lancer les tâches périodiques
            </button>
          )}
        </div>
      </header>
      <Err m={err} />
      {job && <p className="msg info mono">{job}</p>}
      {d && (
        <>
          <div className="kc-grid">
            <Kpi
              tone="blue"
              icon="list"
              label="Annonces actives"
              value={d.supply.published}
              sub={`${d.supply.freshPct} % confirmées depuis moins de 14 jours`}
            />
            <Kpi
              tone="green"
              icon="users"
              label="Comptes actifs"
              value={d.demand.users}
              sub={`${d.demand.searches} recherches · ${d.demand.views} vues`}
            />
            <Kpi
              tone="sky"
              icon="chat"
              label="Contacts"
              value={d.demand.contacts}
              sub={`Taux de contact : ${d.demand.contactRatePct} %`}
            />
            <Kpi
              tone="gold"
              icon="shield"
              label="Signalements ouverts"
              value={d.quality.openReports}
              sub={`${d.quality.pendingReview} annonce(s) à valider`}
            />
          </div>

          <div className="dash-row">
            <Panel
              icon="map"
              title="Offre par quartier"
              subtitle="Annonces actives, dix premiers quartiers"
            >
              <div className="hbars">
                {d.supply.byNeighborhood.map((n: any) => (
                  <div key={n._id}>
                    <div className="hbar-top">
                      <span>{n._id}</span>
                      <span>{n.n}</span>
                    </div>
                    <div className="hbar-line">
                      <div className="hbar-track">
                        <span style={{ width: `${(n.n / maxN) * 100}%` }} />
                      </div>
                      <em className="hbar-pct">{Math.round((n.n / d.supply.published) * 100)} %</em>
                    </div>
                  </div>
                ))}
                {d.supply.byNeighborhood.length === 0 && (
                  <p className="empty">Aucune annonce active.</p>
                )}
              </div>
            </Panel>
            <Panel icon="shield" tone="gold" title="Qualité et confiance">
              <div className="table-wrap">
                <table className="t2">
                  <tbody>
                    <tr>
                      <td>Identité vérifiée</td>
                      <td className="n">
                        <Chip tone="ok">{d.supply.verifiedPct} %</Chip>
                      </td>
                    </tr>
                    <tr>
                      <td>Taux de signalement</td>
                      <td className="n">
                        <Chip tone={d.quality.reportRatePct > 10 ? 'bad' : 'mute'}>
                          {d.quality.reportRatePct} %
                        </Chip>
                      </td>
                    </tr>
                    <tr>
                      <td>« Déjà louée » signalées</td>
                      <td className="n">{d.quality.rentedReports}</td>
                    </tr>
                    <tr>
                      <td>Annonces en attente</td>
                      <td className="n">
                        <Chip tone={d.quality.pendingReview ? 'warn' : 'ok'}>
                          {d.quality.pendingReview}
                        </Chip>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          <div className="dash-row dash-row2">
            <Panel
              icon="cash"
              tone="green"
              title="Revenus par produit"
              subtitle="Net après remboursements (FCFA)"
            >
              <div className="table-wrap">
                <table className="t2">
                  <thead>
                    <tr>
                      <th>Produit</th>
                      <th className="n">Net</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.revenue.byProduct.map((r: any) => (
                      <tr key={r.account}>
                        <td>{NAMES[r.account] ?? r.account}</td>
                        <td className="n mono">{r.net.toLocaleString('fr-FR')}</td>
                      </tr>
                    ))}
                    {d.revenue.byProduct.length === 0 && (
                      <tr>
                        <td colSpan={2} className="empty">
                          Aucun encaissement.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel icon="share" tone="sky" title="Acquisition et monétisation">
              <div className="table-wrap">
                <table className="t2">
                  <tbody>
                    <tr>
                      <td>Annonceurs payants</td>
                      <td className="n">{d.revenue.payingAdvertisers}</td>
                    </tr>
                    <tr>
                      <td>Clics sur les liens de partage</td>
                      <td className="n">{d.acquisition.shareClicks}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
