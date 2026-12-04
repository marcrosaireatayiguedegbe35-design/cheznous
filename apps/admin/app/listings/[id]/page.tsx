'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../../lib/api';
import { can } from '../../../lib/perms';
import { Chip, Err, Ok, Panel, useStaff } from '../../../components/shell';
import { Ico } from '../../../components/icons';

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
const REASONS: Record<string, string> = {
  scam: 'Arnaque',
  already_rented: 'Déjà louée',
  fake_photos: 'Fausses photos',
  undeclared_intermediary: 'Intermédiaire non déclaré',
  misleading_price: 'Prix trompeur',
  discriminatory: 'Contenu discriminatoire',
  other: 'Autre',
};
const RATES: Record<string, string> = { morning: 'Matinée', evening: 'Soirée', day: 'Journée' };
const ATTRS: Record<string, string> = {
  bedrooms: 'Chambres',
  bathrooms: 'Douches',
  area: 'Surface (m²)',
  furnished: 'Meublé',
  water: 'Eau',
  electricity: 'Électricité',
  fenced: 'Clôturé',
  wifi: 'Wi-Fi',
  ac: 'Climatisation',
  kitchen: 'Cuisine équipée',
  parking: 'Parking',
};
const CATS: Record<string, string> = {
  housing: 'Logement',
  room_coliving: 'Chambre / colocation',
  short_stay: 'Courte durée',
};
const fmt = (d?: string) =>
  d ? new Date(d).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const fmtD = (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');
const money = (n?: number) => (n === undefined ? '—' : `${n.toLocaleString('fr-FR')} FCFA`);

export default function ListingDetail() {
  const staff = useStaff();
  const { id } = useParams<{ id: string }>();
  const [l, setL] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [cur, setCur] = useState(0);
  const [box, setBox] = useState(false);
  const load = useCallback(
    () =>
      api(`/admin/listings/${id}`)
        .then(setL)
        .catch((e) => setErr(errMsg(e))),
    [id],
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

  if (!l)
    return (
      <>
        <Link href="/listings" className="back-link">
          ← Retour aux annonces
        </Link>
        <Err m={err} />
      </>
    );
  const [tone, label] = STATUS[l.status] ?? ['mute', l.status];
  const photos: any[] = l.photos;
  const unit = l.period === 'day' ? '/ jour' : '/ mois';
  const kind = l.owner?.profile?.kind;
  return (
    <>
      <Link href="/listings" className="back-link">
        <Ico name="list" /> Retour aux annonces
      </Link>
      <header className="page-header">
        <span className="page-header-ico">
          <Ico name="home" />
        </span>
        <div>
          <h1>{l.title}</h1>
          <p className="page-subtitle">
            <span className="mono">{l.ref}</span> · {CATS[l.category] ?? l.category} ·{' '}
            {l.neighborhood?.name ?? l.neighborhood?.slug}, {l.city}
          </p>
        </div>
        <div className="page-actions">
          <Chip tone={tone}>{label}</Chip>
          {l.openReports > 0 && <Chip tone="bad">{l.openReports} signalement(s) ouvert(s)</Chip>}
        </div>
      </header>
      <Err m={err} />
      <Ok m={ok} />
      {l.rejectedReason && <p className="msg err">Motif du refus : {l.rejectedReason}</p>}

      <div className="dash-row">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
          <Panel
            icon="list"
            title={`Photos (${photos.length})`}
            subtitle="Cliquez sur une photo pour l’agrandir."
          >
            {photos.length === 0 ? (
              <p className="empty">Aucune photo.</p>
            ) : (
              <>
                <button
                  type="button"
                  className="gal-main"
                  onClick={() => setBox(true)}
                  aria-label="Agrandir la photo"
                >
                  <img src={photos[cur].url} alt={`Photo ${cur + 1} de ${photos.length}`} />
                  <span className="gal-count">
                    {cur + 1} / {photos.length}
                  </span>
                </button>
                <div className="gal-thumbs">
                  {photos.map((p, i) => (
                    <button
                      key={p.url}
                      type="button"
                      className={i === cur ? 'on' : ''}
                      onClick={() => setCur(i)}
                      aria-label={`Photo ${i + 1}`}
                    >
                      <img src={p.thumbUrl ?? p.url} alt="" />
                    </button>
                  ))}
                </div>
                <p className="muted mono" style={{ fontSize: '.75rem', marginTop: '.6rem' }}>
                  Empreinte de la photo affichée : {photos[cur].hash ?? '—'}
                </p>
              </>
            )}
          </Panel>

          <Panel icon="file" title="Description">
            <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{l.description || '—'}</p>
          </Panel>

          <Panel icon="cash" tone="green" title="Prix et conditions">
            <p className="price-big">
              {money(l.price)}{' '}
              <small className="muted" style={{ fontSize: '.9rem', fontWeight: 600 }}>
                {unit}
                {l.stay ? ' (à partir de)' : ''}
              </small>
            </p>
            <dl className="kv">
              {l.advanceMonths !== undefined && (
                <>
                  <dt>Avance / caution</dt>
                  <dd>{l.advanceMonths} mois de loyer</dd>
                </>
              )}
              {l.fees && (
                <>
                  <dt>Frais de visite</dt>
                  <dd>{l.fees.visitFee?.free ? 'Gratuite' : money(l.fees.visitFee?.amount)}</dd>
                  <dt>Commission</dt>
                  <dd>
                    {l.fees.commission?.none
                      ? 'Aucune'
                      : l.fees.commission?.months
                        ? `${l.fees.commission.months} mois de loyer`
                        : money(l.fees.commission?.amount)}
                  </dd>
                </>
              )}
              <dt>Disponible à partir du</dt>
              <dd>{fmtD(l.availableFrom)}</dd>
            </dl>
            {l.stay && (
              <div className="table-wrap" style={{ marginTop: '.8rem' }}>
                <table className="t2">
                  <thead>
                    <tr>
                      <th>Formule</th>
                      <th>Horaires</th>
                      <th className="n">Prix</th>
                    </tr>
                  </thead>
                  <tbody>
                    {l.stay.rates.map((r: any) => (
                      <tr key={r.code + (r.days ?? '')}>
                        <td>{r.code === 'package' ? `Forfait ${r.days} jours` : RATES[r.code]}</td>
                        <td>{r.start ? `${r.start} – ${r.end}` : '—'}</td>
                        <td className="n mono">{r.price.toLocaleString('fr-FR')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="muted" style={{ fontSize: '.85rem' }}>
                  Capacité : {l.stay.maxGuests ?? '—'} personne(s) · Dates occupées :{' '}
                  {l.stay.blockedDates.length ? l.stay.blockedDates.join(', ') : 'aucune'} ·
                  Demandes de réservation : {l.stayRequests}
                </p>
              </div>
            )}
          </Panel>

          <Panel icon="shield" tone="sky" title="Caractéristiques">
            <div className="tags">
              {Object.entries(l.attributes).map(([k, v]) => (
                <Chip key={k} tone="info">
                  {ATTRS[k] ?? k} : {typeof v === 'boolean' ? (v ? 'oui' : 'non') : String(v)}
                </Chip>
              ))}
              {Object.keys(l.attributes).length === 0 && <span className="muted">Aucune.</span>}
            </div>
            {l.coliving && (
              <p style={{ marginTop: '.8rem' }}>
                Profil colocataire :{' '}
                {Object.entries(l.coliving)
                  .map(([k, v]) => `${k} = ${v}`)
                  .join(' · ')}
              </p>
            )}
          </Panel>

          <Panel
            icon="map"
            title="Localisation"
            subtitle="La position exacte est privée : visible du personnel seulement."
          >
            <dl className="kv">
              <dt>Quartier</dt>
              <dd>
                {l.neighborhood?.name ?? l.neighborhood?.slug}, {l.city}
              </dd>
              <dt>Repère</dt>
              <dd>{l.landmark || '—'}</dd>
              <dt>Adresse (privée)</dt>
              <dd>
                {l.address || '—'}{' '}
                {l.revealAddress && <Chip tone="warn">révélée aux contacts</Chip>}
              </dd>
              <dt>Position exacte</dt>
              <dd className="mono">
                {l.exactLocation ? (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${l.exactLocation.lat}&mlon=${l.exactLocation.lng}#map=18/${l.exactLocation.lat}/${l.exactLocation.lng}`}
                    target="_blank"
                    rel="noopener"
                  >
                    {l.exactLocation.lat.toFixed(5)}, {l.exactLocation.lng.toFixed(5)}
                  </a>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Position publique</dt>
              <dd className="mono">
                {l.publicLocation
                  ? `${l.publicLocation.lat.toFixed(5)}, ${l.publicLocation.lng.toFixed(5)} (zone approximative)`
                  : '—'}
              </dd>
            </dl>
          </Panel>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0 }}>
          <Panel icon="shield" tone="gold" title="Décision">
            <div className="item-actions" style={{ marginTop: 0 }}>
              {l.status === 'pending_review' && can(staff, 'moderation') && (
                <>
                  <button
                    className="primary"
                    onClick={() =>
                      run(
                        () =>
                          api(`/admin/listings/${l.id}/review`, { body: { action: 'approve' } }),
                        'Annonce publiée',
                      )
                    }
                  >
                    Approuver
                  </button>
                  <button
                    className="danger"
                    onClick={() => {
                      const reason = prompt('Motif du refus ?');
                      if (reason)
                        void run(
                          () =>
                            api(`/admin/listings/${l.id}/review`, {
                              body: { action: 'reject', reason },
                            }),
                          'Annonce refusée',
                        );
                    }}
                  >
                    Refuser
                  </button>
                </>
              )}
              {can(staff, 'listings') && !['hidden', 'removed'].includes(l.status) && (
                <button
                  onClick={() =>
                    run(
                      () => api('/admin/listings/bulk', { body: { ids: [l.id], action: 'hide' } }),
                      'Annonce masquée',
                    )
                  }
                >
                  Masquer
                </button>
              )}
              {can(staff, 'listings') && l.status !== 'removed' && (
                <button
                  className="danger"
                  onClick={() =>
                    confirm('Retirer cette annonce ?') &&
                    run(
                      () =>
                        api('/admin/listings/bulk', { body: { ids: [l.id], action: 'remove' } }),
                      'Annonce retirée',
                    )
                  }
                >
                  Retirer
                </button>
              )}
              {!can(staff, 'listings') && !can(staff, 'moderation') && (
                <span className="muted">Lecture seule pour votre rôle.</span>
              )}
            </div>
            <dl className="kv" style={{ marginTop: '1rem' }}>
              <dt>Créée le</dt>
              <dd>{fmt(l.createdAt)}</dd>
              <dt>Publiée le</dt>
              <dd>{fmt(l.publishedAt)}</dd>
              <dt>Dernière confirmation</dt>
              <dd>{fmt(l.lastConfirmedAt)}</dd>
              <dt>Expire le</dt>
              <dd>{fmt(l.expiresAt)}</dd>
              <dt>Vérification</dt>
              <dd>Niveau {l.verificationLevel ?? 1}</dd>
              <dt>Vues / contacts / favoris</dt>
              <dd>
                {l.counters?.views ?? 0} / {l.counters?.contacts ?? 0} /{' '}
                {l.counters?.favorites ?? 0}
              </dd>
            </dl>
          </Panel>

          <Panel icon="users" title="Annonceur">
            {l.owner ? (
              <>
                <dl className="kv">
                  <dt>Nom</dt>
                  <dd>
                    {l.owner.profile?.displayName ?? l.owner.name}{' '}
                    <Chip tone={kind === 'intermediary' ? 'warn' : 'mute'}>
                      {kind ?? 'sans profil'}
                    </Chip>
                  </dd>
                  <dt>Téléphone</dt>
                  <dd className="mono">
                    {l.owner.phone} {l.owner.phoneVerified && <Chip tone="ok">vérifié</Chip>}
                  </dd>
                  <dt>E-mail</dt>
                  <dd>{l.owner.email ?? '—'}</dd>
                  <dt>Identité</dt>
                  <dd>
                    {l.owner.identityVerifiedAt ? (
                      <Chip tone="ok">vérifiée le {fmtD(l.owner.identityVerifiedAt)}</Chip>
                    ) : (
                      <Chip tone="mute">non vérifiée</Chip>
                    )}
                  </dd>
                  <dt>Compte</dt>
                  <dd>
                    {l.owner.status} · créé le {fmtD(l.owner.createdAt)}
                  </dd>
                  <dt>Annonces</dt>
                  <dd>{l.owner.listingsCount}</dd>
                </dl>
                <p style={{ marginTop: '.8rem' }}>
                  <Link className="btn small" href={`/users?open=${l.owner.id}`}>
                    Voir le compte et sanctionner
                  </Link>
                </p>
              </>
            ) : (
              <p className="empty">Compte introuvable.</p>
            )}
          </Panel>

          <Panel icon="alert" tone="gold" title={`Signaux de fraude (${l.signals.length})`}>
            {l.signals.length === 0 ? (
              <p className="muted">Aucun signal.</p>
            ) : (
              <ul className="items">
                {l.signals.map((s: any, i: number) => (
                  <li key={i} className="item" style={{ padding: '.7rem .9rem' }}>
                    <div className="item-body">
                      <h3>
                        {s.type} <Chip tone="warn">score {s.score}</Chip>
                      </h3>
                      {s.details?.refs && (
                        <p>
                          Photos déjà utilisées par :{' '}
                          {s.details.refs.map((r: string) => (
                            <Link key={r} href={`/listings/${r}`} className="mono">
                              {' '}
                              {r}
                            </Link>
                          ))}
                        </p>
                      )}
                      {s.details?.median && <p>Médiane du quartier : {money(s.details.median)}</p>}
                      <p>{fmt(s.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel icon="shield" title={`Signalements (${l.reports.length})`}>
            {l.reports.length === 0 ? (
              <p className="muted">Aucun signalement.</p>
            ) : (
              <ul className="items">
                {l.reports.map((r: any) => (
                  <li key={r.id} className="item" style={{ padding: '.7rem .9rem' }}>
                    <div className="item-body">
                      <h3>
                        <Chip tone={r.status === 'open' ? 'bad' : 'mute'}>
                          {REASONS[r.reason] ?? r.reason}
                        </Chip>{' '}
                        {r.status === 'open' ? '' : 'traité'}
                      </h3>
                      {r.detail && <p>« {r.detail} »</p>}
                      <p>
                        Par {r.author} · {fmt(r.createdAt)}
                        {r.decision ? ` · décision : ${r.decision}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel icon="clock" title="Historique des statuts">
            {l.history.length === 0 ? (
              <p className="muted">Aucun changement.</p>
            ) : (
              <ol className="timeline">
                {[...l.history].reverse().map((h: any, i: number) => (
                  <li key={i}>
                    <b>
                      {STATUS[h.from]?.[1] ?? h.from ?? '—'} → {STATUS[h.to]?.[1] ?? h.to}
                    </b>
                    <small>
                      {fmt(h.at)}
                      {h.reason ? ` · ${h.reason}` : ''}
                    </small>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>

      {box && photos[cur] && (
        <div
          className="lightbox"
          role="dialog"
          aria-label="Photo agrandie"
          onClick={() => setBox(false)}
        >
          <button className="lb-close" onClick={() => setBox(false)} aria-label="Fermer">
            ✕
          </button>
          {photos.length > 1 && (
            <button
              className="lb-nav lb-prev"
              aria-label="Précédente"
              onClick={(e) => {
                e.stopPropagation();
                setCur((cur + photos.length - 1) % photos.length);
              }}
            >
              ‹
            </button>
          )}
          <img
            src={photos[cur].url}
            alt={`Photo ${cur + 1}`}
            onClick={(e) => e.stopPropagation()}
          />
          {photos.length > 1 && (
            <button
              className="lb-nav lb-next"
              aria-label="Suivante"
              onClick={(e) => {
                e.stopPropagation();
                setCur((cur + 1) % photos.length);
              }}
            >
              ›
            </button>
          )}
          <span className="lb-cap">
            {cur + 1} / {photos.length}
          </span>
        </div>
      )}
    </>
  );
}
