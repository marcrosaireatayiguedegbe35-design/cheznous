'use client';
import { useState } from 'react';
import { formatMoney } from '@plateforme/shared';
import { t } from '../lib/i18n';

const MAX = 1_000_000;
const STEP = 5_000;

/** Curseur de budget à deux poignées. Les champs minPrice / maxPrice sont envoyés avec le formulaire. */
export function PriceRange({ min, max }: { min: number; max: number }) {
  const [lo, setLo] = useState(min);
  const [hi, setHi] = useState(Math.min(max, MAX));
  const pct = (v: number) => (v / MAX) * 100;
  return (
    <div>
      <div className="relative">
        <div className="absolute left-0 right-0 top-[12px] h-1 rounded bg-chip" />
        <div
          className="absolute top-[12px] h-1 rounded bg-brand"
          style={{ left: `${pct(lo)}%`, right: `${100 - pct(hi)}%` }}
        />
        <div className="dual-range">
          <input
            type="range"
            name={lo > 0 ? 'minPrice' : undefined}
            aria-label={t('search.minPrice')}
            min={0}
            max={MAX}
            step={STEP}
            value={lo}
            onChange={(e) => setLo(Math.min(Number(e.target.value), hi - STEP))}
          />
          <input
            type="range"
            name={hi < MAX ? 'maxPrice' : undefined}
            aria-label={t('search.maxPrice')}
            min={0}
            max={MAX}
            step={STEP}
            value={hi}
            onChange={(e) => setHi(Math.max(Number(e.target.value), lo + STEP))}
          />
        </div>
      </div>
      <div className="mt-2 flex justify-between text-sm text-muted" aria-live="polite">
        <span>{formatMoney(lo)}</span>
        <span>{hi >= MAX ? `${formatMoney(MAX)}+` : formatMoney(hi)}</span>
      </div>
    </div>
  );
}
