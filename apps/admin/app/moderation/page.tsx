'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../lib/api';
import { Chip, Err, Ok, PageHeader, Panel } from '../../components/shell';
import { Ico } from '../../components/icons';

const REASONS: Record<string, string> = {
  scam: 'Arnaque',
  already_rented: 'Déjà louée',
  fake_photos: 'Fausses photos',
  undeclared_intermediary: 'Intermédiaire non déclaré',
  misleading_price: 'Prix trompeur',
  discriminatory: 'Contenu discriminatoire',
  other: 'Autre',
};

export default function Moderation() {
  const [q, setQ] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const load = useCallback(
    () =>
      api('/admin/moderation/queue')
        .then(setQ)
        .catch((e) => setErr(errMsg(e))),
    [],
  );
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
        icon="shield"
        title="Modération"
        subtitle="File triée par priorité : gravité × nombre de signalements, nouvel annonceur, signaux de fraude."
      />
      <Err m={err} />
      <Ok m={ok} />
      <Panel
        icon="list"
        title={`À traiter (${q.length})`}
        subtitle="Validez, refusez ou sanctionnez ; chaque décision est journalisée."
      >
        <label>
          Note de décision (facultatif)
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <ul className="items" style={{ marginTop: '1rem' }}>
          {q.map((i) => (
            <li key={i.kind + i.id} className="item">
              {i.thumb ? <img className="item-thumb" src={i.thumb} alt="" loading="lazy" /> : null}
              <span className={`item-ico ${i.kind}`}>
                <Ico name={i.kind === 'listing' ? 'list' : 'alert'} />
              </span>
              <div className="item-body">
                <h3>
                  {i.title}{' '}
                  <span className="muted mono" style={{ fontWeight: 500, fontSize: '.8rem' }}>
                    {i.ref}
                  </span>
                </h3>
                <p>
                  {i.kind === 'listing' ? (
                    <Chip tone="info">À valider</Chip>
                  ) : (
                    <Chip tone="bad">{REASONS[i.reason] ?? i.reason}</Chip>
                  )}{' '}
                  <Chip tone="mute">Priorité {i.priority}</Chip>
                  {i.signals?.map((s: string) => (
                    <span key={s}>
                      {' '}
                      <Chip tone="warn">{s}</Chip>
                    </span>
                  ))}
                </p>
                {i.price !== undefined && (
                  <p>
                    <b>{i.price.toLocaleString('fr-FR')} FCFA</b>
                    {i.period === 'day' ? ' / jour' : ' / mois'}
                    {i.ownerName ? ` · ${i.ownerName}` : ''}
                    {i.photoCount !== undefined ? ` · ${i.photoCount} photo(s)` : ''}
                  </p>
                )}
                {i.excerpt && <p className="clip">{i.excerpt}</p>}
                {i.detail && <p>{i.detail}</p>}
                <p>
                  <Link className="btn small" href={`/listings/${i.listingId}`}>
                    Voir la fiche complète
                  </Link>
                </p>
                <div className="item-actions">
                  {i.kind === 'listing' ? (
                    <>
                      <button
                        className="primary small"
                        onClick={() =>
                          run(
                            () =>
                              api(`/admin/listings/${i.id}/review`, {
                                body: { action: 'approve' },
                              }),
                            'Annonce publiée',
                          )
                        }
                      >
                        Approuver
                      </button>
                      <button
                        className="small danger"
                        onClick={() =>
                          run(
                            () =>
                              api(`/admin/listings/${i.id}/review`, {
                                body: { action: 'reject', reason: note || 'Non conforme' },
                              }),
                            'Annonce refusée',
                          )
                        }
                      >
                        Refuser
                      </button>
                    </>
                  ) : (
                    [
                      ['dismiss', 'Classer sans suite'],
                      ['hide_listing', "Masquer l'annonce"],
                      ['warn', 'Avertir'],
                      ['suspend_user', 'Suspendre 7 j'],
                      ['ban_user', 'Bannir'],
                    ].map(([dec, l]) => (
                      <button
                        key={dec}
                        className={`small${dec === 'dismiss' ? ' primary' : dec === 'ban_user' ? ' danger' : ''}`}
                        onClick={() =>
                          (dec === 'ban_user' && !confirm('Bannir le compte et le numéro ?')) ||
                          run(
                            () =>
                              api(`/admin/reports/${i.id}/decide`, {
                                body: {
                                  decision: dec,
                                  note: note || undefined,
                                  days: dec === 'suspend_user' ? 7 : undefined,
                                },
                              }),
                            'Décision enregistrée',
                          )
                        }
                      >
                        {l}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {q.length === 0 && (
          <p className="empty">La file est vide. Rien à modérer pour le moment.</p>
        )}
      </Panel>
    </>
  );
}
