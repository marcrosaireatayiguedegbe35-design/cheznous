'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@plateforme/ui';
import {
  BENIN_CITIES,
  BENIN_QUARTERS,
  DEFAULT_RULES,
  resolveRule,
  type StayRate,
} from '@plateforme/shared';
import { ErrorBox, Field, Select, TextInput } from '../../../components/form';
import { Chips, Pill, Stage, StageCard, StageSelect } from '../../../components/stage';
import { PageHeader } from '../../../components/page-header';
import { ghostBtn, pillBtn } from '../../../components/panel';
import { RatesEditor } from '../../../components/rates-editor';
import { api, errMsg, fieldErrMsg } from '../../../lib/api';
import { t } from '../../../lib/i18n';
import { uploadPhoto, type Photo } from '../../../lib/upload';
import { useSession } from '../../../lib/session';

const OTHER = '__other';

const STEPS = [
  'category',
  'location',
  'features',
  'price',
  'photos',
  'description',
  'preview',
] as const;

/** Photo de fond de chaque étape (public/categories, crédits dans CREDITS.md). */
const STEP_IMG = [
  '/categories/house.webp',
  '/how-hero.webp',
  '/categories/studio.webp',
  '/banner.webp',
  '/categories/short.webp',
  '/categories/apartment.webp',
  '/how-hero.webp',
];

/** Compression côté client avant envoi (économie de données mobiles). */
async function compress(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b ?? file), 'image/jpeg', 0.8));
}

export default function PublishPage() {
  const { me, refresh } = useSession();
  const [step, setStep] = useState(0);
  const [cats, setCats] = useState<any[]>([]);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ field: string; code: string; params?: any }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState({ kind: 'individual', displayName: '' });
  const [result, setResult] = useState<any>(null);
  const [d, setD] = useState<any>({
    category: 'housing',
    propertyType: 'apartment',
    price: '',
    period: 'month',
    advanceMonths: 2,
    stay: { rates: [] as StayRate[], maxGuests: '' },
    attributes: {},
    photos: [] as Photo[],
    description: '',
    revealAddress: false,
    revealLocation: true,
    mapsUrl: '',
    fees: { visitFee: { free: true }, commission: { none: true } },
    coliving: { housingGender: 'mixed', status: 'any', smoker: 'no', pets: 'no' },
  });
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api('/catalog/categories')
      .then(setCats)
      .catch(() => {});
  }, []);

  const cat = cats.find((c) => c.code === d.category);
  const maxAdvance = useMemo(() => {
    try {
      return resolveRule<number>(DEFAULT_RULES, 'max_advance_months', {
        country: 'BJ',
        category: d.category,
      });
    } catch {
      return null;
    }
  }, [d.category]);
  const isColiving =
    d.category === 'room_coliving' && ['coliving_room', 'coliving_spot'].includes(d.propertyType);
  const isShort = d.category === 'short_stay';
  const isInter =
    me?.profile?.kind === 'intermediary' || (!me?.profile && profile.kind === 'intermediary');
  const quarters = BENIN_QUARTERS[d.citySlug] ?? [];
  const set = (patch: any) => setD((p: any) => ({ ...p, ...patch }));
  const msgFor = (field: string) =>
    errors
      .filter((e) => e.field === field || e.field.startsWith(`${field}.`))
      .map((e) => fieldErrMsg(e.code, e.params))
      .join(' ');

  const payload = () => ({
    category: d.category,
    propertyType: d.propertyType,
    title: d.title || undefined,
    description: d.description ?? '',
    price: isShort ? undefined : d.price ? Number(d.price) : undefined,
    period: d.period,
    advanceMonths: isShort || d.advanceMonths === '' ? undefined : Number(d.advanceMonths),
    stay: isShort
      ? {
          rates: d.stay.rates.filter((r: StayRate) => r.price > 0),
          maxGuests: d.stay.maxGuests ? Number(d.stay.maxGuests) : undefined,
        }
      : undefined,
    fees: isInter ? d.fees : undefined,
    zoneName: d.zoneName?.trim() || undefined,
    citySlug: d.citySlug || undefined,
    landmark: d.landmark || undefined,
    location: d.location,
    revealAddress: !!d.revealAddress,
    address: d.address || undefined,
    mapsUrl: d.mapsUrl?.trim() || undefined,
    revealLocation: !!d.revealLocation,
    availableFrom: d.availableFrom ? new Date(d.availableFrom).toISOString() : undefined,
    attributes: d.attributes,
    coliving: isColiving ? d.coliving : undefined,
    photos: d.photos,
  });

  /** Brouillon enregistré automatiquement à chaque étape. */
  const save = async () => {
    const body = Object.fromEntries(Object.entries(payload()).filter(([, v]) => v !== undefined));
    if (!draftId) {
      const r = await api('/listings', { body });
      setDraftId(r.id);
      return r.id as string;
    }
    await api(`/listings/${draftId}`, { method: 'PATCH', body });
    return draftId;
  };

  const next = async () => {
    setErr(null);
    setBusy(true);
    try {
      if (step === 0 && !me?.profile) {
        await api('/me/profile', { body: profile });
        await refresh();
      }
      if (step >= 1) await save();
      setStep((s) => Math.min(s + 1, STEPS.length - 1));
    } catch (e: any) {
      setErr(
        e.code === 'validation_error'
          ? e.body.issues.map((i: any) => `${i.path}: ${i.message}`).join(' · ')
          : errMsg(e),
      );
    } finally {
      setBusy(false);
    }
  };

  const publish = async () => {
    setErr(null);
    setErrors([]);
    setBusy(true);
    try {
      const id = await save();
      setResult(await api(`/listings/${id}/submit`, { body: {} }));
    } catch (e: any) {
      if (e.code === 'listing_invalid') setErrors(e.body.errors);
      else setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (me === undefined) return <main className="px-4 py-8">…</main>;
  if (me === null)
    return (
      <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
        <PageHeader title={t('publish.title')} backHref="/fr" />
        <div className="flex flex-col items-center gap-4 rounded-3xl bg-white p-6 text-center shadow-card">
          <span className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-brand-soft text-brand">
            <Icon name="plus" size={34} />
          </span>
          <p className="text-muted">{t('publish.loginFirst')}</p>
          <Link className={pillBtn} href="/fr/connexion?next=/fr/publier">
            {t('nav.login')}
          </Link>
          <Link className={ghostBtn} href="/fr/inscription">
            {t('nav.signup')}
          </Link>
        </div>
      </main>
    );
  if (result) {
    const live = result.listing.status === 'published';
    return (
      <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
        <PageHeader title={t('publish.title')} backHref="/fr/tableau-de-bord" />
        <div className="flex flex-col items-center gap-4 rounded-3xl bg-white p-6 text-center shadow-card">
          <span
            className={`inline-flex h-20 w-20 items-center justify-center rounded-full ${live ? 'bg-gradient-to-br from-brand to-[#14664f] text-white' : 'bg-warn-bg text-warn'}`}
          >
            <Icon name={live ? 'check' : 'shield'} size={38} />
          </span>
          <h2 className="text-xl font-extrabold">
            {live ? t('publish.published') : t('publish.pending')}
          </h2>
          {result.signals?.length > 0 && (
            <p className="text-sm text-muted">{t('publish.signalsNote')}</p>
          )}
          <Link className={pillBtn} href="/fr/tableau-de-bord">
            {t('profile.myListings')}
          </Link>
          {live && (
            <Link className={ghostBtn} href={`/fr/annonce/${result.listing.ref}`}>
              {t('profile.see')}
            </Link>
          )}
        </div>
      </main>
    );
  }
  const total = STEPS.length;
  const nextBtn = (
    <>
      <ErrorBox message={err} />
      {step < total - 1 ? (
        <button
          className="al-btn"
          onClick={next}
          disabled={
            busy ||
            (step === 0 && !me.profile && profile.displayName.length < 2) ||
            (step === 1 && ((d.zoneName ?? '').trim().length < 2 || !d.citySlug))
          }
        >
          {busy ? '…' : t('publish.next')}
        </button>
      ) : (
        <button className="al-btn" onClick={publish} disabled={busy}>
          {busy ? '…' : t('publish.publish')}
        </button>
      )}
      {step > 0 && (
        <button type="button" className="al-link" onClick={() => setStep(step - 1)}>
          {t('publish.back')}
        </button>
      )}
    </>
  );

  return (
    <Stage
      img={STEP_IMG[step]!}
      title={t(`publish.s${step}.title`)}
      lead={t(`publish.s${step}.lead`)}
      onBack={step > 0 ? () => setStep(step - 1) : undefined}
      backHref="/fr"
      progress={{
        step,
        total,
        label: t('publish.step', { n: step + 1, total }),
      }}
    >
      {step === 0 && (
        <>
          {!me.profile && (
            <>
              <Chips
                value={profile.kind}
                onPick={(kind) => setProfile({ ...profile, kind })}
                items={['individual', 'intermediary', 'agency', 'host'].map((k) => ({
                  value: k,
                  label: t(`kind.${k}`),
                }))}
              />
              <p className="al-hint">{t('publish.profileKindHint')}</p>
              <Pill icon="user" label={t('publish.displayName')}>
                <input
                  required
                  value={profile.displayName}
                  onChange={(e) => setProfile({ ...profile, displayName: e.target.value })}
                />
              </Pill>
            </>
          )}
          <span className="al-label">{t('publish.category')}</span>
          <Chips
            value={d.category}
            onPick={(code) => {
              const c = cats.find((x) => x.code === code);
              set({ category: code, propertyType: c?.types[0]?.code, attributes: {} });
            }}
            items={cats.map((c) => ({ value: c.code, label: c.name }))}
          />
          <span className="al-label">{t('publish.type')}</span>
          <Chips
            value={d.propertyType}
            onPick={(v) => set({ propertyType: v })}
            items={(cat?.types ?? []).map((x: any) => ({ value: x.code, label: x.name }))}
          />
        </>
      )}

      {step === 1 && (
        <>
          <StageSelect
            icon="building"
            label={t('publish.cityLabel')}
            placeholder={t('publish.cityPlaceholder')}
            value={d.citySlug}
            onPick={(v) => set({ citySlug: v, zoneName: '', zoneOther: false })}
            options={BENIN_CITIES.map((c) => ({ value: c.slug, label: c.name }))}
            error={msgFor('city')}
          />
          {quarters.length > 0 && !d.zoneOther ? (
            <StageSelect
              icon="pin"
              label={t('publish.zoneLabel')}
              placeholder={t('publish.zonePick')}
              value={d.zoneName}
              onPick={(v) =>
                v === OTHER ? set({ zoneName: '', zoneOther: true }) : set({ zoneName: v })
              }
              options={[
                ...quarters.map((q) => ({ value: q, label: q })),
                { value: OTHER, label: t('publish.zoneOther') },
              ]}
              error={msgFor('neighborhoodSlug') || msgFor('zoneName')}
            />
          ) : (
            <Pill
              icon="pin"
              label={t('publish.zoneLabel')}
              error={msgFor('neighborhoodSlug') || msgFor('zoneName')}
            >
              <input
                minLength={2}
                maxLength={60}
                autoComplete="off"
                placeholder={t('publish.zonePlaceholder')}
                value={d.zoneName ?? ''}
                onChange={(e) => set({ zoneName: e.target.value })}
              />
            </Pill>
          )}
          {d.zoneOther && quarters.length > 0 && (
            <button
              type="button"
              className="al-link"
              onClick={() => set({ zoneOther: false, zoneName: '' })}
            >
              {t('publish.zoneBackToList')}
            </button>
          )}
          <Pill icon="pin" label={t('publish.landmark')}>
            <input
              value={d.landmark ?? ''}
              onChange={(e) => set({ landmark: e.target.value })}
              maxLength={120}
            />
          </Pill>
          <Pill icon="map" label={t('publish.mapsLabel')} error={msgFor('mapsUrl')}>
            <input
              type="url"
              inputMode="url"
              autoComplete="off"
              placeholder={t('publish.mapsPlaceholder')}
              value={d.mapsUrl ?? ''}
              onChange={(e) => set({ mapsUrl: e.target.value })}
              maxLength={600}
            />
          </Pill>
          <a
            className="al-link"
            href="https://www.google.com/maps"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('publish.mapsOpen')} ↗
          </a>
          <label className="al-check">
            <input
              type="checkbox"
              checked={d.revealLocation}
              onChange={(e) => set({ revealLocation: e.target.checked })}
            />
            <span>{t('publish.revealLocation')}</span>
          </label>
          <label className="al-check">
            <input
              type="checkbox"
              checked={d.revealAddress}
              onChange={(e) => set({ revealAddress: e.target.checked })}
            />
            <span>{t('publish.revealAddress')}</span>
          </label>
          {d.revealAddress && (
            <Pill icon="home" label={t('publish.address')}>
              <input
                value={d.address ?? ''}
                onChange={(e) => set({ address: e.target.value })}
                maxLength={200}
              />
            </Pill>
          )}
        </>
      )}

      {step === 2 && (
        <>
          {cat?.attributes.map((a: any) =>
            a.type === 'boolean' ? (
              <label key={a.code} className="al-check">
                <input
                  type="checkbox"
                  checked={!!d.attributes[a.code]}
                  onChange={(e) =>
                    set({ attributes: { ...d.attributes, [a.code]: e.target.checked } })
                  }
                />
                <span>{a.label}</span>
              </label>
            ) : (
              <Pill
                key={a.code}
                icon="list"
                label={`${a.label}${a.unit ? ` (${a.unit})` : ''}${a.required ? ' *' : ''}`}
                error={msgFor(`attributes.${a.code}`)}
              >
                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  value={d.attributes[a.code] ?? ''}
                  onChange={(e) =>
                    set({
                      attributes: {
                        ...d.attributes,
                        [a.code]: e.target.value === '' ? undefined : Number(e.target.value),
                      },
                    })
                  }
                />
              </Pill>
            ),
          )}
          {isColiving && (
            <StageCard>
              <p className="font-semibold">{t('publish.colivingProfile')}</p>
              <p className="text-sm text-muted">{t('publish.colivingNote')}</p>
              {[
                ['housingGender', 'coliving.gender', ['mixed', 'women', 'men'], 'coliving.gender.'],
                [
                  'status',
                  'coliving.statusLabel',
                  ['student', 'worker', 'any'],
                  'coliving.status.',
                ],
                ['smoker', 'coliving.smoker', ['yes', 'no'], 'yesno.'],
                ['pets', 'coliving.pets', ['yes', 'no'], 'yesno.'],
              ].map(([key, label, values, prefix]) => (
                <Field key={key as string} label={t(label as string)}>
                  <Select
                    value={d.coliving[key as string]}
                    onChange={(e) =>
                      set({ coliving: { ...d.coliving, [key as string]: e.target.value } })
                    }
                  >
                    {(values as string[]).map((v) => (
                      <option key={v} value={v}>
                        {t(`${prefix}${v}`)}
                      </option>
                    ))}
                  </Select>
                </Field>
              ))}
            </StageCard>
          )}
        </>
      )}

      {step === 3 && (
        <>
          <Pill icon="home" label={t('publish.titleField')} error={msgFor('title')}>
            <input
              required
              minLength={5}
              maxLength={120}
              value={d.title ?? ''}
              onChange={(e) => set({ title: e.target.value })}
            />
          </Pill>
          {isShort ? (
            <>
              <StageCard>
                <RatesEditor
                  rates={d.stay.rates}
                  onChange={(rates) => set({ stay: { ...d.stay, rates } })}
                />
                {msgFor('stay') && <ErrorBox message={msgFor('stay')} />}
                <Field label={t('publish.stay.maxGuests')}>
                  <TextInput
                    type="number"
                    min={1}
                    max={50}
                    inputMode="numeric"
                    value={d.stay.maxGuests}
                    onChange={(e) => set({ stay: { ...d.stay, maxGuests: e.target.value } })}
                  />
                </Field>
              </StageCard>
              <p className="al-hint">{t('publish.stay.note')}</p>
            </>
          ) : (
            <>
              <Pill
                icon="bolt"
                label={t('publish.price')}
                hint={t('publish.priceHint')}
                error={msgFor('price')}
              >
                <input
                  required
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={d.price}
                  onChange={(e) => set({ price: e.target.value })}
                />
              </Pill>
              <Pill
                icon="lock"
                label={t('publish.advance')}
                hint={maxAdvance ? t('publish.advanceHint', { max: maxAdvance }) : undefined}
                error={msgFor('advanceMonths')}
              >
                <input
                  type="number"
                  min={0}
                  max={maxAdvance ?? 60}
                  value={d.advanceMonths}
                  onChange={(e) => set({ advanceMonths: e.target.value })}
                />
              </Pill>
              {maxAdvance && Number(d.advanceMonths) > maxAdvance && (
                <p className="al-banner">{t('publish.advanceExceeded', { max: maxAdvance })}</p>
              )}
            </>
          )}
          {isInter && (
            <StageCard>
              <p className="font-semibold">{t('publish.fees')}</p>
              <p className="text-sm text-muted">{t('publish.feesNote')}</p>
              <label className="flex min-h-touch items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={d.fees.visitFee.free}
                  onChange={(e) =>
                    set({
                      fees: {
                        ...d.fees,
                        visitFee: {
                          free: e.target.checked,
                          amount: e.target.checked ? undefined : (d.fees.visitFee.amount ?? 0),
                        },
                      },
                    })
                  }
                />{' '}
                {t('publish.visitFree')}
              </label>
              {!d.fees.visitFee.free && (
                <Field label={t('publish.visitAmount')}>
                  <TextInput
                    type="number"
                    min={0}
                    value={d.fees.visitFee.amount ?? ''}
                    onChange={(e) =>
                      set({
                        fees: {
                          ...d.fees,
                          visitFee: { free: false, amount: Number(e.target.value) },
                        },
                      })
                    }
                  />
                </Field>
              )}
              <label className="flex min-h-touch items-center gap-2">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={d.fees.commission.none}
                  onChange={(e) =>
                    set({
                      fees: {
                        ...d.fees,
                        commission: {
                          none: e.target.checked,
                          months: e.target.checked ? undefined : 1,
                        },
                      },
                    })
                  }
                />{' '}
                {t('publish.commissionNone')}
              </label>
              {!d.fees.commission.none && (
                <Field label={t('publish.commissionMonths')}>
                  <TextInput
                    type="number"
                    min={0}
                    step="0.5"
                    value={d.fees.commission.months ?? ''}
                    onChange={(e) =>
                      set({
                        fees: {
                          ...d.fees,
                          commission: { none: false, months: Number(e.target.value) },
                        },
                      })
                    }
                  />
                </Field>
              )}
              {msgFor('fees') && <ErrorBox message={msgFor('fees')} />}
            </StageCard>
          )}
        </>
      )}

      {step === 4 && (
        <>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={async (e) => {
              const files = Array.from(e.target.files ?? []);
              setErr(null);
              setBusy(true);
              try {
                for (const f of files) {
                  if (d.photos.length >= 15) break;
                  const blob = await compress(f);
                  const p = await uploadPhoto(blob);
                  setD((x: any) => ({ ...x, photos: [...x.photos, p] }));
                }
              } catch (x) {
                setErr(errMsg(x));
              } finally {
                setBusy(false);
                e.target.value = '';
              }
            }}
          />
          <ul className="al-photos3">
            {d.photos.map((p: Photo, i: number) => (
              <li key={p.url} className="al-ph has">
                <img src={p.thumbUrl ?? p.url} alt={`Photo ${i + 1}`} />
                <button
                  type="button"
                  aria-label="Retirer la photo"
                  className="x"
                  onClick={() => set({ photos: d.photos.filter((x: Photo) => x.url !== p.url) })}
                >
                  <Icon name="close" size={14} />
                </button>
              </li>
            ))}
            {d.photos.length < 15 && (
              <li>
                <button
                  type="button"
                  className="al-ph w-full"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                >
                  <Icon name="plus" size={26} />
                  {busy ? t('publish.uploading') : t('publish.addPhotos')}
                </button>
              </li>
            )}
          </ul>
          <p className="al-hint text-center">
            {t('publish.photosHint', { min: 3, max: 15 })} ·{' '}
            {t('publish.photosCount', { n: d.photos.length })}
          </p>
          {msgFor('photos') && <p className="al-err">{msgFor('photos')}</p>}
        </>
      )}

      {step === 5 && (
        <>
          <div className="al-group">
            <span className="al-label">{t('publish.description')}</span>
            <textarea
              className="al-area"
              value={d.description}
              maxLength={3000}
              placeholder={t('publish.descriptionHint')}
              onChange={(e) => set({ description: e.target.value })}
            />
            {msgFor('description') && <p className="al-err">{msgFor('description')}</p>}
          </div>
          <Pill icon="bell" label={t('publish.availableFrom')}>
            <input
              type="date"
              value={d.availableFrom ?? ''}
              onChange={(e) => set({ availableFrom: e.target.value })}
            />
          </Pill>
        </>
      )}

      {step === 6 && (
        <>
          <div className="al-recap">
            <strong className="text-lg">{d.title}</strong>
            <span>
              {isShort
                ? `${t('stay.from')} ${Math.min(...d.stay.rates.filter((r: StayRate) => r.price > 0).map((r: StayRate) => r.price), Infinity).toLocaleString('fr-FR')} FCFA ${t('stay.perDay')}`
                : `${Number(d.price).toLocaleString('fr-FR')} FCFA / mois`}{' '}
              · {d.zoneName}, {BENIN_CITIES.find((c) => c.slug === d.citySlug)?.name}
            </span>
            <span>
              {isShort ? '' : `${t('listing.advance', { n: d.advanceMonths })} · `}
              {d.photos.length} photos
              {d.mapsUrl ? ' · 📍' : ''}
            </span>
            {d.description && (
              <span className="whitespace-pre-line opacity-90">{d.description}</span>
            )}
          </div>
          <p className="al-hint">{t('publish.reviewNote')}</p>
          {errors.length > 0 && (
            <div role="alert" className="al-banner text-left">
              <p className="font-semibold">{t('publish.fixErrors')}</p>
              <ul className="list-disc pl-5">
                {errors.map((e, i) => (
                  <li key={i}>{fieldErrMsg(e.code, e.params)}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {nextBtn}
    </Stage>
  );
}
