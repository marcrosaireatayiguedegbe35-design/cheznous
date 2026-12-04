'use client';
import { useEffect, useState } from 'react';
import { Button } from '@plateforme/ui';
import { formatDate, formatMoney } from '@plateforme/shared';
import { AuthGate } from '../../../../components/auth-gate';
import { api } from '../../../../lib/api';
import { t } from '../../../../lib/i18n';

function Receipt({ id }: { id: string }) {
  const [r, setR] = useState<any>(null);
  useEffect(() => {
    api(`/me/receipts/${id}`)
      .then(setR)
      .catch(() => setR(false));
  }, [id]);
  if (r === false) return <main className="px-4 py-8">{t('err.receipt_not_found')}</main>;
  if (!r) return null;
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-3 px-4 py-8">
      <h1 className="text-2xl font-bold">
        {t('receipt.title')} {r.number}
      </h1>
      <p>
        {t('receipt.date')} : {formatDate(new Date(r.date))}
      </p>
      <p>
        {t('receipt.product')} : {r.product}
      </p>
      <p>
        {t('receipt.amount')} : {formatMoney(r.amount)}
      </p>
      <p className="text-sm text-muted">{t('receipt.note')}</p>
      <Button className="print:hidden" onClick={() => window.print()}>
        {t('receipt.print')}
      </Button>
    </main>
  );
}
export default function Page({ params }: { params: { orderId: string } }) {
  return (
    <AuthGate>
      <Receipt id={params.orderId} />
    </AuthGate>
  );
}
