'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Button, Icon } from '@plateforme/ui';
import { api, errMsg } from '../lib/api';
import { t } from '../lib/i18n';
import { useSession } from '../lib/session';
import { ErrorBox, Field, Select, TextArea, TextInput } from './form';

const REASONS = [
  'scam',
  'already_rented',
  'fake_photos',
  'undeclared_intermediary',
  'misleading_price',
  'discriminatory',
  'other',
];

/**
 * Contact : WhatsApp (via la redirection tracée /c/…) et révélation du numéro au clic (R21, R22).
 * `bar` : barre fixe en bas de l'écran sur mobile ; `card` : carte sur grand écran.
 */
export function ContactPanel({
  listingRef,
  layout,
  stay,
  priceLabel,
  unitLabel,
}: {
  listingRef: string;
  layout: 'bar' | 'card';
  stay?: boolean;
  priceLabel?: string;
  unitLabel?: string;
}) {
  const [phone, setPhone] = useState<{ phone: string; address?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState(false);
  const reveal = async (token?: string) => {
    setErr(null);
    try {
      setPhone(
        await api(`/listings/${listingRef}/reveal-phone`, {
          body: token ? { captchaToken: token } : {},
        }),
      );
      setCaptcha(false);
    } catch (e: any) {
      if (e.code === 'captcha_required') setCaptcha(true);
      else setErr(errMsg(e));
    }
  };
  const book = (
    <a
      href="#reserver"
      className="inline-flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] bg-brand px-3 text-[0.95rem] font-bold text-brand-fg"
    >
      {t('stay.cta')}
    </a>
  );
  const wa = (
    <a
      href={`/c/${listingRef}/whatsapp?src=site`}
      target="_blank"
      rel="noopener"
      className={
        stay
          ? 'inline-flex min-h-[52px] min-w-[52px] items-center justify-center gap-2 rounded-[14px] border border-line bg-white px-3 font-semibold text-brand'
          : 'inline-flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] bg-brand px-3 text-[0.95rem] font-bold text-brand-fg'
      }
    >
      <Icon name="chat" /> <span className={stay ? 'sr-only' : ''}>{t('actions.whatsapp')}</span>
    </a>
  );
  const ph = phone ? (
    <a
      href={`tel:${phone.phone}`}
      className="inline-flex min-h-[52px] min-w-[52px] items-center justify-center gap-2 rounded-[14px] border border-line bg-white px-3 font-semibold text-brand"
    >
      <Icon name="phone" /> {phone.phone}
    </a>
  ) : (
    <button
      type="button"
      aria-label={t('actions.showPhone')}
      onClick={() => reveal()}
      className="inline-flex min-h-[52px] min-w-[52px] items-center justify-center gap-2 rounded-[14px] border border-line bg-white px-3 font-semibold text-brand"
    >
      <Icon name="phone" />{' '}
      <span className={layout === 'bar' ? 'sr-only' : ''}>{t('actions.showPhone')}</span>
    </button>
  );
  const extra = (
    <>
      {phone?.address && (
        <p className="rounded-2xl bg-warn-bg px-4 py-3 text-sm">
          {t('actions.address')} : {phone.address}
        </p>
      )}
      {captcha && (
        <div className="rounded-2xl border border-line bg-white p-3">
          <p className="text-sm">{t('actions.captcha')}</p>
          {/* Captcha fictif de développement : à remplacer par un prestataire réel */}
          <Button onClick={() => reveal('dev-ok')}>{t('actions.captchaOk')}</Button>
        </div>
      )}
      <ErrorBox message={err} />
    </>
  );
  if (layout === 'bar') {
    return (
      <div className="fixed bottom-0 left-1/2 w-full max-w-[430px] -translate-x-1/2 z-40 flex flex-col gap-2 border-t border-line bg-white p-3 shadow-bar md:hidden">
        {extra}
        <div className="flex items-center gap-3">
          {priceLabel && (
            <div className="shrink-0 leading-tight">
              <strong className="block font-display text-[1.05rem] font-bold text-brand">
                {priceLabel}
              </strong>
              {unitLabel && <span className="text-xs text-muted">{unitLabel}</span>}
            </div>
          )}
          <div className="flex min-w-0 flex-1 gap-2">
            {ph}
            {stay ? (
              <>
                {wa}
                {book}
              </>
            ) : (
              wa
            )}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="hidden flex-col gap-3 rounded-3xl bg-white p-4 shadow-card md:flex">
      {wa}
      {ph}
      {extra}
    </div>
  );
}

/** Visite et signalement (R7 : le signalement est toujours visible). */
export function MoreActions({ listingRef }: { listingRef: string }) {
  const { me } = useSession();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [panel, setPanel] = useState<null | 'visit' | 'report'>(null);
  const [slot, setSlot] = useState('');
  const [reason, setReason] = useState('scam');
  const [detail, setDetail] = useState('');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setPanel(panel === 'visit' ? null : 'visit')}>
          <Icon name="pin" size={18} /> {t('actions.requestVisit')}
        </Button>
        <Button variant="secondary" onClick={() => setPanel(panel === 'report' ? null : 'report')}>
          <Icon name="shield" size={18} /> {t('report.button')}
        </Button>
      </div>
      <ErrorBox message={err} />
      {msg && (
        <p role="status" className="rounded-2xl bg-brand-soft px-4 py-3 text-brand">
          {msg}
        </p>
      )}
      {panel === 'visit' &&
        (me ? (
          <form
            className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-card"
            onSubmit={async (e) => {
              e.preventDefault();
              setErr(null);
              try {
                await api(`/listings/${listingRef}/visit-requests`, {
                  body: { slots: [new Date(slot).toISOString()] },
                });
                setMsg(t('actions.visitSent'));
                setPanel(null);
              } catch (x) {
                setErr(errMsg(x));
              }
            }}
          >
            <Field label={t('actions.visitSlot')} hint={t('actions.visitHint')}>
              <TextInput
                type="datetime-local"
                required
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
              />
            </Field>
            <Button type="submit">{t('actions.send')}</Button>
          </form>
        ) : (
          <p>
            <Link className="underline" href="/fr/connexion">
              {t('nav.login')}
            </Link>{' '}
            {t('actions.loginRequired')}
          </p>
        ))}
      {panel === 'report' && (
        <form
          className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-card"
          onSubmit={async (e) => {
            e.preventDefault();
            setErr(null);
            try {
              await api('/reports', {
                body: { listingId: listingRef, reason, detail: detail || undefined },
              });
              setMsg(t('report.sent'));
              setPanel(null);
            } catch (x) {
              setErr(errMsg(x));
            }
          }}
        >
          <Field label={t('report.reason')}>
            <Select value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(`report.reason.${r}`)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('report.detail')}>
            <TextArea value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={1000} />
          </Field>
          <Button type="submit">{t('report.send')}</Button>
        </form>
      )}
    </div>
  );
}
