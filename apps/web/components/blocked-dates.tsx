'use client';
import { useState } from 'react';
import { Button } from '@plateforme/ui';
import { api, errMsg } from '../lib/api';
import { t } from '../lib/i18n';
import { TextInput } from './form';

/** Calendrier indicatif : l'annonceur marque les dates déjà occupées (aucune réservation en ligne). */
export function BlockedDates({ id, initial }: { id: string; initial: string[] }) {
  const today = new Date().toISOString().slice(0, 10);
  const [dates, setDates] = useState<string[]>((initial ?? []).filter((d) => d >= today));
  const [date, setDate] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="mt-3 rounded-2xl bg-chip p-3">
      <p className="font-semibold">{t('dash.availability')}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {dates.length === 0 && <span className="text-sm text-muted">{t('stay.noBlocked')}</span>}
        {dates.map((d) => (
          <button
            key={d}
            type="button"
            aria-label={`${t('publish.stay.remove')} ${d}`}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-white px-3 text-sm shadow-card"
            onClick={() => setDates(dates.filter((x) => x !== d))}
          >
            {new Date(`${d}T00:00:00`).toLocaleDateString('fr-FR')} ✕
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <TextInput
          type="date"
          min={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-label={t('dash.blockDate')}
        />
        <Button
          variant="secondary"
          disabled={!date || dates.includes(date)}
          onClick={() => {
            setDates([...dates, date].sort());
            setDate('');
          }}
        >
          +
        </Button>
      </div>
      <Button
        className="mt-2"
        onClick={async () => {
          try {
            await api(`/listings/${id}/blocked-dates`, { method: 'PUT', body: { dates } });
            setMsg(t('dash.datesSaved'));
          } catch (e) {
            setMsg(errMsg(e));
          }
        }}
      >
        {t('dash.saveDates')}
      </Button>
      {msg && (
        <p role="status" className="mt-1 text-sm">
          {msg}
        </p>
      )}
    </div>
  );
}
