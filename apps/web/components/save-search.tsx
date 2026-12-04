'use client';
import { useState } from 'react';
import { api, errMsg } from '../lib/api';
import { t } from '../lib/i18n';

export function SaveSearch({ criteria }: { criteria: Record<string, string> }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-2">
      <button
        className="inline-flex min-h-touch items-center rounded-2xl border border-line bg-white px-4"
        onClick={async () => {
          try {
            await api('/saved-searches', {
              body: { criteria, frequency: 'daily', channel: 'internal' },
            });
            setMsg(t('search.saved'));
          } catch (e) {
            setMsg(errMsg(e));
          }
        }}
      >
        {t('search.save')}
      </button>
      {msg && (
        <span role="status" className="text-sm">
          {msg}
        </span>
      )}
    </div>
  );
}
