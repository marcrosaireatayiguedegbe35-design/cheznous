import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, Icon, Notice, type IconName } from '@plateforme/ui';
import { formatDate, formatMoney } from '@plateforme/shared';
import { ListingCard } from '../../../../components/cards';
import { Gallery } from '../../../../components/gallery';
import { ContactPanel, MoreActions } from '../../../../components/listing-actions';
import { GoogleMapBlock } from '../../../../components/google-map-block';
import { StayBooking } from '../../../../components/stay-booking';
import { serverApi } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';
import { rateHours, rateTitle, sortRates } from '../../../../lib/stay';

export const dynamic = 'force-dynamic';

const site = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export async function generateMetadata({ params }: { params: { ref: string } }): Promise<Metadata> {
  const l = await serverApi(`/listings/${params.ref}`);
  if (!l) return {};
  return {
    title: `${l.title} — ${formatMoney(l.price)}`,
    description: (l.description ?? '').slice(0, 150),
    openGraph: {
      title: l.title,
      description: `${formatMoney(l.price)} ${l.category === 'short_stay' ? '/ jour' : '/ mois'} — Réf. ${l.ref}`,
      images: [`${site}/api/v1/listings/${l.ref}/visual/landscape.png`],
    },
  };
}

function CheckCircle({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="m8.3 12.3 2.5 2.5 5-5.2"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Bloc d'information : titre à icône puis contenu dans un encadré (modèle Carentrix). */
function Block({
  id,
  icon,
  title,
  children,
}: {
  id?: string;
  icon: IconName;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="mb-5">
      <p className="mb-3 flex items-center gap-2 text-[0.95rem] font-bold">
        <Icon name={icon} size={18} className="shrink-0 text-brand" />
        {title}
      </p>
      <div className="rounded-[14px] border border-line bg-white px-4 py-3 text-sm font-semibold">
        {children}
      </div>
    </section>
  );
}

/** Tuile de caractéristique : icône, valeur, libellé. */
function Tile({ icon, value, label }: { icon: IconName; value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-0.5 overflow-hidden rounded-xl border border-line px-1 py-3 text-center">
      <Icon name={icon} size={20} className="text-brand" />
      <strong className="max-w-full break-words text-[clamp(0.7rem,3.3vw,0.85rem)] leading-tight">
        {value}
      </strong>
      <span className="text-[0.72rem] text-muted">{label}</span>
    </div>
  );
}

export default async function ListingPage({ params }: { params: { ref: string } }) {
  const l = await serverApi(`/listings/${params.ref}`);
  if (!l) notFound();
  const similar = (await serverApi(`/listings/${params.ref}/similar`)) ?? [];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Offer',
    name: l.title,
    price: l.price,
    priceCurrency: 'XOF',
    availability: 'https://schema.org/InStock',
    itemOffered: {
      '@type': 'Accommodation',
      name: l.title,
      numberOfRooms: l.bedrooms,
      address: { '@type': 'PostalAddress', addressLocality: l.city, addressCountry: 'BJ' },
    },
  };
  const a = l.attributes ?? {};
  const isStay = l.category === 'short_stay';
  const unit = isStay ? t('stay.perDay') : '/ mois';
  const price = formatMoney(l.price);
  const typeName = t(`detail.type.${l.propertyType}`);
  const yn = (v: unknown) => (v ? t('detail.yes') : t('detail.no'));
  const tiles: [IconName, string, string][] = [
    ['bed', a.bedrooms !== undefined ? String(a.bedrooms) : '–', t('detail.tile.bedrooms')],
    ['bath', a.bathrooms !== undefined ? String(a.bathrooms) : '–', t('detail.tile.bathrooms')],
    ['area', a.area ? `${a.area} m²` : '–', t('detail.tile.area')],
    ['home', typeName === `detail.type.${l.propertyType}` ? '–' : typeName, t('detail.tile.type')],
    isStay
      ? ['user', l.stay?.maxGuests ? String(l.stay.maxGuests) : '–', t('detail.tile.guests')]
      : ['sofa', yn(a.furnished), t('detail.tile.furnished')],
    isStay
      ? ['sofa', yn(true), t('detail.tile.furnished')]
      : [
          'lock',
          l.advanceMonths !== undefined ? t('detail.months', { n: l.advanceMonths }) : '–',
          t('detail.tile.advance'),
        ],
  ];
  const equipments = (
    ['furnished', 'water', 'electricity', 'fenced', 'wifi', 'ac', 'kitchen', 'parking'] as const
  ).filter((k) => a[k]);
  const owner = l.owner;
  return (
    <main className="bg-white pb-28">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Gallery photos={l.photos ?? []} title={l.title} listingId={l.id} listingRef={l.ref} />

      <div className="relative -mt-6 rounded-t-3xl bg-white px-[1.1rem] pt-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[1.3rem] font-bold leading-tight tracking-tight">
              {l.title}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {l.neighborhood?.name}, {l.city}
              {l.landmark ? ` · ${l.landmark}` : ''} · {t('listing.ref')} {l.ref}
            </p>
          </div>
          <p className="shrink-0 whitespace-nowrap text-right font-display text-[1.15rem] font-extrabold text-brand">
            {isStay && (
              <small className="block text-xs font-medium text-muted">{t('stay.from')}</small>
            )}
            {price}
            <small className="block text-xs font-medium text-muted">{unit}</small>
          </p>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {l.badges?.map((b: any) => (
            <Badge key={b.type}>
              <Icon name="check" size={14} />
              {b.type === 'identityVerified'
                ? t('badge.identityVerified', { date: formatDate(new Date(b.date)) })
                : b.type === 'availabilityConfirmed'
                  ? t('badge.availabilityConfirmed', { days: b.days })
                  : t(`badge.${b.type}`)}
            </Badge>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2.5">
          {tiles.map(([icon, value, label]) => (
            <Tile key={label} icon={icon} value={value} label={label} />
          ))}
        </div>
      </div>

      <div className="mt-5 px-[1.1rem]">
        <Block icon="file" title={t('listing.description')}>
          <p className="whitespace-pre-line font-medium text-muted">{l.description}</p>
        </Block>

        {equipments.length > 0 && (
          <section id="equipements" className="mb-5">
            <p className="mb-3 flex items-center gap-2 text-[0.95rem] font-bold">
              <CheckCircle className="shrink-0 text-brand" /> {t('detail.equipments')}
            </p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              {equipments.map((k) => (
                <li key={k} className="flex items-center gap-2 text-sm font-semibold">
                  <CheckCircle className="shrink-0 text-brand" /> {t(`detail.eq.${k}`)}
                </li>
              ))}
            </ul>
          </section>
        )}

        {l.stay && (
          <Block icon="bolt" title={t('stay.title')}>
            <ul className="divide-y divide-line">
              {sortRates(l.stay.rates).map((r: any) => (
                <li
                  key={r.code + (r.days ?? '')}
                  className="flex items-center justify-between py-2"
                >
                  <span>
                    {rateTitle(r)}
                    {rateHours(r) && (
                      <span className="ml-1 font-normal text-muted">({rateHours(r)})</span>
                    )}
                  </span>
                  <span className="font-display font-bold text-brand">{formatMoney(r.price)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 font-bold">{t('stay.blocked')}</p>
            <p className="font-medium text-muted">
              {l.stay.blockedDates?.length
                ? l.stay.blockedDates
                    .map((d: string) => formatDate(new Date(`${d}T00:00:00Z`)))
                    .join(', ')
                : t('stay.noBlocked')}
            </p>
            <p className="mt-1 text-xs font-normal text-muted">{t('stay.blockedNote')}</p>
          </Block>
        )}

        {(l.advanceMonths !== undefined ||
          l.availableFrom ||
          (owner?.kind === 'intermediary' && l.fees) ||
          l.coliving) && (
          <Block icon="shield" title={t('listing.conditions')}>
            <ul className="list-disc pl-5 font-medium">
              {l.advanceMonths !== undefined && (
                <li>{t('listing.advance', { n: l.advanceMonths })}</li>
              )}
              {l.availableFrom && (
                <li>
                  {t('listing.availableFrom', { date: formatDate(new Date(l.availableFrom)) })}
                </li>
              )}
            </ul>
            {owner?.kind === 'intermediary' && l.fees && (
              <div className="mt-3 rounded-xl bg-warn-bg p-3 text-warn">
                <p className="font-bold">{t('listing.intermediaryFees')}</p>
                <p>
                  {t('listing.visitFee')} :{' '}
                  {l.fees.visitFee?.free
                    ? t('listing.free')
                    : formatMoney(l.fees.visitFee?.amount ?? 0)}
                </p>
                <p>
                  {t('listing.commission')} :{' '}
                  {l.fees.commission?.none
                    ? t('listing.none')
                    : l.fees.commission?.months
                      ? t('listing.months', { n: l.fees.commission.months })
                      : formatMoney(l.fees.commission?.amount ?? 0)}
                </p>
              </div>
            )}
            {l.coliving && (
              <p className="mt-3 font-medium">
                {t('listing.colivingProfile')} : {t(`coliving.gender.${l.coliving.housingGender}`)},{' '}
                {t(`coliving.status.${l.coliving.status}`)}, {t('coliving.smoker')} :{' '}
                {t(`yesno.${l.coliving.smoker}`)}, {t('coliving.pets')} :{' '}
                {t(`yesno.${l.coliving.pets}`)}
              </p>
            )}
          </Block>
        )}

        <div className="mb-5">
          <Notice>{t('safety.neverPayBeforeVisit')}</Notice>
        </div>

        {isStay && (
          <div className="mb-5">
            <Notice>{t('safety.shortStay')}</Notice>
            <div className="mt-4">
              <StayBooking
                listingRef={l.ref}
                rates={l.stay.rates}
                maxGuests={l.stay.maxGuests}
                blockedDates={l.stay.blockedDates ?? []}
                booked={l.stay.booked ?? []}
              />
            </div>
          </div>
        )}

        {owner && (
          <Block icon="user" title={t('detail.advertiser')}>
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-brand-soft text-lg font-bold text-brand">
                {(owner.displayName ?? '?').slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="font-bold">{owner.displayName}</p>
                <p className="text-xs font-normal text-muted">
                  {t(`kind.${owner.kind}`)} · {t('profile.listings', { n: owner.listingsCount })} ·{' '}
                  {t('profile.since', { date: formatDate(new Date(owner.since)) })}
                </p>
              </div>
            </div>
            {owner.slug && (
              <Link
                href={`/fr/annonceur/${owner.slug}`}
                className="mt-2 inline-block font-bold text-brand"
              >
                {t('profile.see')}
              </Link>
            )}
          </Block>
        )}

        {l.placeMap && (
          <section className="mb-5">
            <p className="mb-3 flex items-center gap-2 text-[0.95rem] font-bold">
              <Icon name="pin" size={18} className="text-brand" /> {t('detail.location')}
            </p>
            <GoogleMapBlock place={l.placeMap} />
          </section>
        )}

        <div className="mb-5">
          <MoreActions listingRef={l.ref} />
        </div>

        {similar.length > 0 && (
          <section aria-labelledby="sim" className="mb-4">
            <h2 id="sim" className="mb-3 font-display text-lg font-bold">
              {t('listing.similar')}
            </h2>
            <ul className="grid gap-4">
              {similar.map((s: any) => (
                <ListingCard key={s.ref} l={s} />
              ))}
            </ul>
          </section>
        )}
      </div>

      <ContactPanel
        listingRef={l.ref}
        layout="bar"
        stay={isStay}
        priceLabel={price}
        unitLabel={unit}
      />
    </main>
  );
}
