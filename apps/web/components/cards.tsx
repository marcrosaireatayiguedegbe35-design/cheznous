import Link from 'next/link';
import { Badge, Icon } from '@plateforme/ui';
import { formatMoney } from '@plateforme/shared';
import { t } from '../lib/i18n';
import { FavButton } from './fav-button';

export interface Card {
  id?: string;
  ref: string;
  title: string;
  price: number;
  neighborhoodSlug?: string;
  city?: string;
  bedrooms?: number;
  bathrooms?: number;
  category?: string;
  maxGuests?: number;
  area?: number;
  furnished?: boolean;
  thumb?: string;
  sponsored?: boolean;
  ownerKind?: string;
  verificationLevel?: number;
  availabilityDays?: number;
}

export function Stat({
  icon,
  children,
}: {
  icon: 'bed' | 'bath' | 'area';
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-muted">
      <Icon name={icon} size={16} />
      {children}
    </span>
  );
}

export function ListingCard({
  l,
  nbName,
  wide,
  row,
}: {
  l: Card;
  nbName?: string;
  wide?: boolean;
  row?: boolean;
}) {
  const specs = (
    <div className="flex flex-wrap gap-x-3">
      {l.bedrooms !== undefined && <Stat icon="bed">{l.bedrooms}</Stat>}
      {l.bathrooms !== undefined && <Stat icon="bath">{l.bathrooms}</Stat>}
      {l.area !== undefined && <Stat icon="area">{l.area} m²</Stat>}
    </div>
  );
  const info = (
    <div className="flex min-w-0 flex-col gap-0.5">
      <p className="line-clamp-1 text-base font-bold">{l.title}</p>
      <p className="flex items-center gap-1 text-sm text-muted">
        <Icon name="pin" size={14} className="shrink-0 text-brand" />
        <span className="line-clamp-1">
          {nbName ?? l.neighborhoodSlug}, {l.city}
        </span>
      </p>
      <p className="text-base font-bold text-brand">
        {l.category === 'short_stay' && (
          <span className="text-xs font-normal text-muted">{t('stay.from')} </span>
        )}
        {formatMoney(l.price)}{' '}
        <span className="text-xs font-normal text-muted">
          {l.category === 'short_stay' ? t('stay.perDay') : '/ mois'}
        </span>
      </p>
      {specs}
    </div>
  );
  if (row) {
    // Ligne horizontale (liste des favoris, maquette n°6)
    return (
      <li className="relative rounded-2xl bg-white p-3 shadow-card">
        <Link href={`/fr/annonce/${l.ref}`} className="flex gap-3">
          {l.thumb ? (
            <img
              src={l.thumb}
              alt=""
              loading="lazy"
              width={112}
              height={96}
              className="h-24 w-28 shrink-0 rounded-xl bg-line object-cover"
            />
          ) : (
            <div className="h-24 w-28 shrink-0 rounded-xl bg-line" />
          )}
          {info}
        </Link>
        {l.id && (
          <FavButton
            id={l.id}
            listingRef={l.ref}
            className="absolute right-3 top-3 !bg-transparent !shadow-none"
          />
        )}
      </li>
    );
  }
  return (
    <li
      className={`relative overflow-hidden rounded-2xl bg-white shadow-card ${wide ? 'w-[15.5rem] shrink-0 snap-start' : ''}`}
    >
      <Link href={`/fr/annonce/${l.ref}`} className="block">
        <div className="relative p-2 pb-0">
          {l.thumb ? (
            <img
              src={l.thumb}
              alt=""
              loading="lazy"
              width={400}
              height={300}
              className="h-36 w-full rounded-xl bg-line object-cover"
            />
          ) : (
            <div className="h-36 w-full rounded-xl bg-line" />
          )}
          <span
            className={`absolute left-4 top-4 rounded-lg px-2.5 py-1 text-xs font-semibold ${l.sponsored ? 'bg-accent text-accent-fg' : 'bg-brand text-brand-fg'}`}
          >
            {l.sponsored
              ? t('label.sponsored')
              : l.category === 'short_stay'
                ? t('stay.badge')
                : t('home.tag')}
          </span>
        </div>
        <div className="flex flex-col gap-1 p-3">
          {info}
          <div className="flex flex-wrap gap-1 pt-1">
            {l.ownerKind === 'intermediary' && (
              <Badge className="bg-warn-bg text-warn">{t('label.intermediary')}</Badge>
            )}
            {l.verificationLevel && l.verificationLevel >= 2 ? (
              <Badge>{t('badge.identityShort')}</Badge>
            ) : (
              <Badge>{t('badge.phoneVerified')}</Badge>
            )}
          </div>
        </div>
      </Link>
      {l.id && <FavButton id={l.id} listingRef={l.ref} className="absolute right-4 top-4" />}
    </li>
  );
}
