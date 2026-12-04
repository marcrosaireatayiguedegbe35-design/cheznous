'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { Err, Ok, PageHeader, Panel } from '../../components/shell';

export default function Content() {
  const [pages, setPages] = useState<any[]>([]);
  const [edit, setEdit] = useState<any>(null);
  const [nbs, setNbs] = useState<any[]>([]);
  const [nb, setNb] = useState({ name: '', city: '', cityCode: '', lat: '', lng: '', aliases: '' });
  const [bc, setBc] = useState({ title: '', body: '' });
  const [rules, setRules] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setPages(await api('/admin/pages'));
    } catch (e) {
      setErr(errMsg(e));
    }
    api('/geo/neighborhoods')
      .then(setNbs)
      .catch(() => {});
    api('/admin/rules')
      .then(setRules)
      .catch(() => {});
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const run = async (fn: () => Promise<unknown>, msg: string) => {
    setErr(null);
    setOk(null);
    try {
      await fn();
      setOk(msg);
      await load();
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  return (
    <>
      <PageHeader
        icon="file"
        title="Contenu et géographie"
        subtitle="Pages versionnées, quartiers, notifications globales et règles métier."
      />
      <Err m={err} />
      <Ok m={ok} />
      <Panel
        icon="file"
        title="Pages (versionnées)"
        subtitle="Les textes juridiques doivent être fournis par le juriste."
      >
        <div className="table-wrap">
          <table className="t2">
            <thead>
              <tr>
                <th>Slug</th>
                <th>Titre</th>
                <th className="n">Version</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {pages.map((p) => (
                <tr key={p.slug}>
                  <td className="mono">{p.slug}</td>
                  <td>{p.title}</td>
                  <td className="n">{p.version}</td>
                  <td>
                    <button className="small" onClick={() => setEdit({ ...p })}>
                      Modifier
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {edit && (
          <form
            style={{ marginTop: '1rem' }}
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () =>
                  api(`/admin/pages/${edit.slug}`, {
                    method: 'PUT',
                    body: { title: edit.title, body: edit.body, kind: edit.kind },
                  }),
                'Page enregistrée (nouvelle version)',
              );
            }}
          >
            <label>
              Titre
              <input
                value={edit.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </label>
            <label>
              Contenu
              <textarea
                rows={8}
                value={edit.body}
                onChange={(e) => setEdit({ ...edit, body: e.target.value })}
              />
            </label>
            <button className="primary" style={{ marginTop: '.8rem' }}>
              Enregistrer
            </button>
          </form>
        )}
      </Panel>
      <div className="dash-row dash-row2">
        <Panel
          icon="map"
          tone="sky"
          title={`Quartiers (${nbs.length})`}
          subtitle="Coordonnées indicatives à valider."
        >
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () =>
                  api('/admin/geo/neighborhoods', {
                    body: {
                      ...nb,
                      lat: Number(nb.lat),
                      lng: Number(nb.lng),
                      aliases: nb.aliases
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  }),
                'Quartier ajouté',
              );
            }}
          >
            {(
              [
                ['name', 'Nom'],
                ['city', 'Ville'],
                ['cityCode', 'Code ville (CTN)'],
                ['lat', 'Latitude'],
                ['lng', 'Longitude'],
                ['aliases', 'Alias (virgules)'],
              ] as const
            ).map(([k, l]) => (
              <label key={k}>
                {l}
                <input
                  required={k !== 'aliases'}
                  value={nb[k]}
                  onChange={(e) => setNb({ ...nb, [k]: e.target.value })}
                />
              </label>
            ))}
            <button className="primary" style={{ flex: '0 0 auto' }}>
              Ajouter
            </button>
          </form>
          <p className="muted" style={{ marginTop: '.8rem', fontSize: '.85rem' }}>
            {nbs.map((n) => n.name).join(' · ')}
          </p>
        </Panel>
        <Panel
          icon="bell"
          tone="gold"
          title="Notification globale"
          subtitle="Envoyée à tous les comptes actifs."
        >
          <label>
            Titre
            <input value={bc.title} onChange={(e) => setBc({ ...bc, title: e.target.value })} />
          </label>
          <label>
            Message
            <input value={bc.body} onChange={(e) => setBc({ ...bc, body: e.target.value })} />
          </label>
          <button
            className="primary"
            style={{ marginTop: '.8rem' }}
            disabled={bc.title.length < 2}
            onClick={() =>
              confirm('Envoyer à tous les comptes actifs ?') &&
              run(async () => {
                const r = await api('/admin/notifications/broadcast', { body: bc });
                setOk(`Envoyée à ${r.sent} comptes`);
              }, 'Envoyée')
            }
          >
            Envoyer
          </button>
        </Panel>
      </div>
      <Panel icon="shield" title="Règles métier en vigueur">
        <div className="table-wrap">
          <table className="t2">
            <thead>
              <tr>
                <th>Pays</th>
                <th>Catégorie</th>
                <th>Clé</th>
                <th>Valeur</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r, i) => (
                <tr key={i}>
                  <td>{r.country}</td>
                  <td>{r.category}</td>
                  <td className="mono">{r.key}</td>
                  <td className="mono">{JSON.stringify(r.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
