'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Button, Notice } from '@plateforme/ui';
import {
  blockedParts,
  endDateOf,
  formatDate,
  formatMoney,
  hasConflict,
  occupancyOf,
  type StayRate,
} from '@plateforme/shared';
import { api, errMsg } from '../lib/api';
import { t } from '../lib/i18n';
import { rateHours, rateTitle, sortRates } from '../lib/stay';
import { useSession } from '../lib/session';
import { ErrorBox, Field, TextArea, TextInput } from './form';

const keyOf = (r: StayRate) => `${r.code}:${r.days ?? ''}`;

/** Demande de réservation : formule + date d'arrivée. Aucun paiement ; l'hôte accepte ou refuse. */
export function StayBooking({
  listingRef,
  rates,
  maxGuests,
  blockedDates,
  booked,
}: {
  listingRef: string;
  rates: StayRate[];
  maxGuests?: number;
  blockedDates: string[];
  booked: string[];
}) {
  const { me } = useSession();
  const sorted = sortRates(rates);
  const [rateKey, setRateKey] = useState(sorted[0] ? keyOf(sorted[0]) : '');
  const [start, setStart] = useState('');
  const [guests, setGuests] = useState(1);
  const [message, setMessage] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const rate = sorted.find((r) => keyOf(r) === rateKey);
  const occupied = useMemo(
    () => [...blockedParts(blockedDates), ...booked],
    [blockedDates, booked],
  );
  const unavailable = !!rate && !!start && hasConflict(occupied, occupancyOf(rate, start));
  const end = rate && start ? endDateOf(rate, start) : '';
  const today = new Date().toISOString().slice(0, 10);

  return (
    <section
      id="reserver"
      aria-labelledby="book"
      className="scroll-mt-4 rounded-3xl bg-white p-4 shadow-card"
    >
      <h2 id="book" className="mb-3 text-lg font-bold">
        {t('stay.book.title')}
      </h2>
      {sent ? (
        <p role="status" className="rounded-2xl bg-brand-soft px-4 py-3 text-brand">
          {t('stay.book.sent', { h: 24 })}
        </p>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            try {
              await api(`/listings/${listingRef}/stay-requests`, {
                body: {
                  rate: { code: rate!.code, days: rate!.days },
                  startDate: start,
                  guests,
                  message: message || undefined,
                },
              });
              setSent(true);
            } catch (x) {
              setErr(errMsg(x));
            }
          }}
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-semibold">{t('stay.book.rate')}</legend>
            {sorted.map((r) => (
              <label key={keyOf(r)} className="cursor-pointer">
                <input
                  type="radio"
                  name="rate"
                  className="peer sr-only"
                  checked={rateKey === keyOf(r)}
                  onChange={() => setRateKey(keyOf(r))}
                />
                <span className="flex min-h-touch items-center justify-between rounded-2xl bg-chip px-4 py-2 peer-checked:bg-brand peer-checked:text-brand-fg peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand">
                  <span className="font-medium">
                    {rateTitle(r)}
                    {rateHours(r) && (
                      <span className="ml-1 text-sm opacity-80">({rateHours(r)})</span>
                    )}
                  </span>
                  <span className="font-bold">{formatMoney(r.price)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <Field label={t('stay.book.start')}>
            <TextInput
              type="date"
              required
              min={today}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </Field>
          {maxGuests && (
            <Field label={t('stay.book.guests')} hint={t('stay.guests', { n: maxGuests })}>
              <TextInput
                type="number"
                min={1}
                max={maxGuests}
                value={guests}
                onChange={(e) => setGuests(Number(e.target.value))}
              />
            </Field>
          )}
          <Field label={t('stay.book.message')}>
            <TextArea
              maxLength={500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </Field>
          {rate && start && (
            <p className="rounded-2xl bg-chip px-4 py-3 font-medium" aria-live="polite">
              {t('stay.book.summary', {
                start: formatDate(new Date(`${start}T00:00:00Z`)),
                end: formatDate(new Date(`${end}T00:00:00Z`)),
              })}
              {' · '}
              {t('stay.book.total')} :{' '}
              <strong className="text-brand">{formatMoney(rate.price)}</strong>
            </p>
          )}
          {unavailable && <ErrorBox message={t('stay.book.unavailable')} />}
          <ErrorBox message={err} />
          <Notice>{t('stay.book.noPayment')}</Notice>
          {me ? (
            <Button type="submit" disabled={!rate || !start || unavailable}>
              {t('stay.book.submit')}
            </Button>
          ) : (
            <p>
              <Link
                className="font-semibold underline"
                href={`/fr/connexion?next=/fr/annonce/${listingRef}`}
              >
                {t('nav.login')}
              </Link>{' '}
              — {t('stay.book.login')}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
