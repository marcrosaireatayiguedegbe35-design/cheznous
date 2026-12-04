'use client';
import { DEFAULT_SLOT_HOURS, type StayRate } from '@plateforme/shared';
import { t } from '../lib/i18n';
import { TextInput } from './form';

const SLOTS = ['morning', 'evening', 'day'] as const;

/** Éditeur de tarifs de courte durée : matinée, soirée, journée et forfaits de plusieurs jours. */
export function RatesEditor({
  rates,
  onChange,
}: {
  rates: StayRate[];
  onChange: (r: StayRate[]) => void;
}) {
  const find = (code: string) => rates.find((r) => r.code === code);
  const packages = rates.filter((r) => r.code === 'package');
  const upsert = (r: StayRate) =>
    onChange([
      ...rates.filter((x) => x.code !== r.code || (r.code === 'package' && x.days !== r.days)),
      r,
    ]);
  const drop = (pred: (r: StayRate) => boolean) => onChange(rates.filter((r) => !pred(r)));
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-lg font-bold">{t('publish.stay.rates')}</legend>
      <p className="text-sm text-muted">{t('publish.stay.hint')}</p>
      {SLOTS.map((code) => {
        const r = find(code);
        const hours = code === 'day' ? null : DEFAULT_SLOT_HOURS[code];
        return (
          <div key={code} className="rounded-2xl bg-chip p-3">
            <label className="flex min-h-touch items-center gap-3 font-semibold">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[rgb(12,74,58)]"
                checked={!!r}
                onChange={(e) =>
                  e.target.checked
                    ? upsert({ code, price: 0, ...(hours ?? {}) })
                    : drop((x) => x.code === code)
                }
              />
              {t(`publish.stay.${code}`)}
            </label>
            {r && (
              <div className="mt-2 flex flex-col gap-2">
                <label className="flex flex-col gap-1 text-sm">
                  {t('publish.stay.price')}
                  <TextInput
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={r.price || ''}
                    onChange={(e) => upsert({ ...r, price: Number(e.target.value) })}
                  />
                </label>
                {hours && (
                  <div className="flex items-center gap-2 text-sm">
                    {t('publish.stay.start')}
                    <TextInput
                      type="time"
                      value={r.start ?? hours.start}
                      onChange={(e) =>
                        upsert({ ...r, start: e.target.value, end: r.end ?? hours.end })
                      }
                    />
                    {t('publish.stay.end')}
                    <TextInput
                      type="time"
                      value={r.end ?? hours.end}
                      onChange={(e) =>
                        upsert({ ...r, end: e.target.value, start: r.start ?? hours.start })
                      }
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
      {packages.map((p) => (
        <div key={p.days} className="flex items-end gap-2 rounded-2xl bg-chip p-3">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            {t('publish.stay.days')}
            <TextInput
              type="number"
              min={2}
              max={30}
              value={p.days ?? ''}
              onChange={(e) =>
                onChange(rates.map((x) => (x === p ? { ...p, days: Number(e.target.value) } : x)))
              }
            />
          </label>
          <label className="flex flex-1 flex-col gap-1 text-sm">
            {t('publish.stay.price')}
            <TextInput
              type="number"
              min={1}
              inputMode="numeric"
              value={p.price || ''}
              onChange={(e) =>
                onChange(rates.map((x) => (x === p ? { ...p, price: Number(e.target.value) } : x)))
              }
            />
          </label>
          <button
            type="button"
            className="min-h-touch px-2 font-semibold text-brand"
            onClick={() => onChange(rates.filter((x) => x !== p))}
          >
            {t('publish.stay.remove')}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="inline-flex min-h-touch items-center justify-center rounded-2xl border border-line font-semibold text-brand"
        onClick={() => {
          const used = new Set(packages.map((p) => p.days));
          let days = 2;
          while (used.has(days)) days++;
          onChange([...rates, { code: 'package', days, price: 0 }]);
        }}
      >
        + {t('publish.stay.addPackage')}
      </button>
    </fieldset>
  );
}
