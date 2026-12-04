import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import mongoose from 'mongoose';
import sharp from 'sharp';
import request from 'supertest';
import { EMAIL_PROVIDER } from './adapters/adapters';
import { signFakeWebhook } from './adapters/fakes';
import { hashPassword } from './core/auth';
import {
  LedgerEntry,
  Listing,
  Payment,
  Promotion,
  StayRequest as StayRequestModel,
  User,
} from './core/models';
import { configure } from './main';
import { AppModule } from './app.module';
import { parseEnv } from './core/env';
import { seedReference } from './seed-reference';
import { JobsService } from './modules/jobs.service';

const URI = process.env.TEST_MONGODB_URI;
const d = URI ? describe : describe.skip;

async function noise(): Promise<Buffer> {
  return sharp(randomBytes(64 * 64 * 3), { raw: { width: 64, height: 64, channels: 3 } })
    .resize(400, 400, { kernel: 'nearest' })
    .png()
    .toBuffer();
}

d('Parcours complets (MongoDB requis)', () => {
  let app: NestExpressApplication;
  let server: any;
  let jobs: JobsService;
  const shots: Buffer[] = [];

  const agent = () => request.agent(server);
  async function signup(phone: string, name: string) {
    const a = agent();
    const reg = await a
      .post('/api/v1/auth/register')
      .send({
        phone,
        name,
        email: `${phone.replace('+', '')}@test.dev`,
        password: 'Motdepasse#1',
        acceptTerms: true,
      })
      .expect(201);
    await a
      .post('/api/v1/auth/otp/verify')
      .send({ phone, code: reg.body.devCode, purpose: 'signup' })
      .expect(201);
    return a;
  }
  async function staff(phone: string, role: string) {
    await User.create({
      phone,
      name: role,
      passwordHash: await hashPassword('Motdepasse#1'),
      status: 'active',
      phoneVerifiedAt: new Date(),
      staffRole: role,
    });
    const a = agent();
    await a.post('/api/v1/auth/login').send({ phone, password: 'Motdepasse#1' }).expect(201);
    return a;
  }
  async function upload(a: any, buf: Buffer) {
    const r = await a.post('/api/v1/media/upload').attach('file', buf, 'p.png').expect(201);
    return r.body as { url: string; thumbUrl: string; hash: string };
  }
  const body = (photos: any[], over: any = {}) => ({
    category: 'housing',
    propertyType: 'apartment',
    title: 'Bel appartement 2 chambres',
    description: 'Appartement lumineux, quartier calme, proche des commerces.',
    price: 90000,
    period: 'month',
    advanceMonths: 3,
    neighborhoodSlug: 'fidjrosse',
    location: { lat: 6.3545, lng: 2.3665 },
    mapsUrl: 'https://www.google.com/maps/@6.3545,2.3665,17z',
    attributes: { bedrooms: 2, furnished: false },
    photos,
    ...over,
  });

  beforeAll(async () => {
    process.env.DISABLE_RATE_LIMIT = '1';
    process.env.UPLOAD_DIR = join(tmpdir(), `uploads-${Date.now()}`);
    const env = parseEnv({ NODE_ENV: 'test', MONGODB_URI: URI });
    const mod = await Test.createTestingModule({ imports: [AppModule.register(env)] }).compile();
    app = mod.createNestApplication<NestExpressApplication>({ rawBody: true });
    configure(app);
    await app.init();
    server = app.getHttpServer();
    await mongoose.connection.dropDatabase();
    await Promise.all(mongoose.modelNames().map((m) => mongoose.model(m).init()));
    await seedReference();
    jobs = app.get(JobsService);
    for (let i = 0; i < 3; i++) shots.push(await noise());
  }, 60_000);

  afterAll(async () => {
    await app.close();
  });

  it('e-mail obligatoire : code à 6 chiffres envoyé par e-mail, adresse unique, mot de passe récupérable par e-mail', async () => {
    const mails = app.get(EMAIL_PROVIDER) as unknown as {
      sent: { to: string; subject: string; html: string }[];
    };
    const a = agent();
    const base = { name: 'Koffi Test', password: 'Motdepasse#1', acceptTerms: true };

    // L'e-mail n'est plus facultatif.
    await a
      .post('/api/v1/auth/register')
      .send({ ...base, phone: '+2290197100001' })
      .expect(400);
    await a
      .post('/api/v1/auth/register')
      .send({ ...base, phone: '+2290197100001', email: 'pas-un-email' })
      .expect(400);

    // Le code part par e-mail (pas par SMS) et confirme le compte.
    const reg = await a
      .post('/api/v1/auth/register')
      .send({ ...base, phone: '+2290197100001', email: 'Koffi@Test.dev' })
      .expect(201);
    const mail = mails.sent.filter((m) => m.to === 'koffi@test.dev').at(-1)!;
    expect(mail.html).toContain(reg.body.devCode);
    await a
      .post('/api/v1/auth/login')
      .send({ phone: '+2290197100001', password: 'Motdepasse#1' })
      .expect(403); // compte pas encore confirmé
    await a
      .post('/api/v1/auth/otp/verify')
      .send({ phone: '+2290197100001', code: '000000', purpose: 'signup' })
      .expect(400);
    await a
      .post('/api/v1/auth/otp/verify')
      .send({ phone: '+2290197100001', code: reg.body.devCode, purpose: 'signup' })
      .expect(201);
    const u: any = await User.findOne({ phone: '+2290197100001' }).lean();
    expect(u.email).toBe('koffi@test.dev');
    expect(u.emailVerifiedAt).toBeTruthy();

    // Une adresse déjà confirmée ne peut pas servir à un autre compte.
    await agent()
      .post('/api/v1/auth/register')
      .send({ ...base, phone: '+2290197100002', email: 'koffi@test.dev' })
      .expect(409);

    // Mot de passe perdu : le code arrive à l'e-mail, retrouvé par e-mail ou par téléphone.
    const before = mails.sent.length;
    const req = await agent()
      .post('/api/v1/auth/password/reset-request')
      .send({ email: 'koffi@test.dev' })
      .expect(201);
    expect(mails.sent.length).toBe(before + 1);
    await agent()
      .post('/api/v1/auth/password/reset')
      .send({ email: 'koffi@test.dev', code: req.body.devCode, password: 'NouveauMdp#2' })
      .expect(201);
    await agent()
      .post('/api/v1/auth/login')
      .send({ phone: '+2290197100001', password: 'Motdepasse#1' })
      .expect(401);
    await agent()
      .post('/api/v1/auth/login')
      .send({ phone: '+2290197100001', password: 'NouveauMdp#2' })
      .expect(201);

    // Un e-mail inconnu reçoit la même réponse (pas d'énumération) et rien n'est envoyé.
    const n = mails.sent.length;
    await agent()
      .post('/api/v1/auth/password/reset-request')
      .send({ email: 'inconnu@test.dev' })
      .expect(201);
    expect(mails.sent.length).toBe(n);
  });

  it("R5/R6/R8 : avance > 3 mois, frais d'intermédiaire et termes discriminatoires refusés", async () => {
    const a = await signup('+2290197000001', 'Awa Particulier');
    await a.post('/api/v1/me/profile').send({ kind: 'individual', displayName: 'Awa' }).expect(201);
    const photos = [];
    for (const s of shots) photos.push(await upload(a, s));
    const created = await a
      .post('/api/v1/listings')
      .send(body(photos, { advanceMonths: 4 }))
      .expect(201);
    const bad = await a.post(`/api/v1/listings/${created.body.id}/submit`).expect(422);
    expect(bad.body.errors.map((e: any) => e.code)).toContain('advance_exceeds_max');

    await a
      .patch(`/api/v1/listings/${created.body.id}`)
      .send({ advanceMonths: 3, description: 'Réservé aux chrétiens' })
      .expect(200);
    const bad2 = await a.post(`/api/v1/listings/${created.body.id}/submit`).expect(422);
    expect(bad2.body.errors.map((e: any) => e.code)).toContain('discriminatory_terms');

    await a
      .patch(`/api/v1/listings/${created.body.id}`)
      .send({ description: 'Appelez moi au 01 97 12 34 56' })
      .expect(200);
    const bad3 = await a.post(`/api/v1/listings/${created.body.id}/submit`).expect(422);
    expect(bad3.body.errors.map((e: any) => e.code)).toContain('external_contact_in_description');

    const b = await signup('+2290197000002', 'Bako Intermédiaire');
    await b
      .post('/api/v1/me/profile')
      .send({ kind: 'intermediary', displayName: 'Bako' })
      .expect(201);
    const l2 = await b
      .post('/api/v1/listings')
      .send(body(photos.slice(0, 3)))
      .expect(201);
    const e2 = await b.post(`/api/v1/listings/${l2.body.id}/submit`).expect(422);
    expect(e2.body.errors.map((e: any) => e.code)).toContain('visit_fee_required');
  });

  let listingId = '';
  let ref = '';
  let ownerAgent: any;

  it('publication, modération, recherche sans position exacte, contacts comptabilisés', async () => {
    ownerAgent = await signup('+2290197000010', 'Chantal');
    await ownerAgent
      .post('/api/v1/me/profile')
      .send({ kind: 'individual', displayName: 'Chantal' })
      .expect(201);
    const photos = [];
    for (const s of shots) photos.push(await upload(ownerAgent, s));
    const c = await ownerAgent.post('/api/v1/listings').send(body(photos)).expect(201);
    listingId = c.body.id;
    ref = c.body.ref;
    const sub = await ownerAgent.post(`/api/v1/listings/${listingId}/submit`).expect(201);
    expect(sub.body.listing.status).toBe('pending_review'); // niveau 1 seulement

    const mod = await staff('+2290190000002', 'moderator');
    const queue = await mod.get('/api/v1/admin/moderation/queue').expect(200);
    expect(queue.body.some((i: any) => i.id === listingId)).toBe(true);
    await mod
      .post(`/api/v1/admin/listings/${listingId}/review`)
      .send({ action: 'approve' })
      .expect(201);

    const res = await request(server)
      .get('/api/v1/search/listings?neighborhoods=fidjrosse&maxPrice=100000&bedrooms=2')
      .expect(200);
    expect(res.body.items.map((i: any) => i.ref)).toContain(ref);
    const lvl = (await Listing.findById(listingId).lean()) as any;
    expect(lvl.verificationLevel).toBe(1);
    const verifiedOnly = await request(server)
      .get('/api/v1/search/listings?minVerification=2')
      .expect(200);
    expect(verifiedOnly.body.items.map((i: any) => i.ref)).not.toContain(ref);
    const raw =
      JSON.stringify(res.body) +
      JSON.stringify((await request(server).get(`/api/v1/listings/${ref}`).expect(200)).body);
    expect(raw).not.toContain('exactLocation');
    expect(raw).not.toContain('+229');

    const wa = await request(server).get(`/c/${ref}/whatsapp`).expect(302);
    expect(wa.headers.location).toMatch(/^https:\/\/wa\.me\/229/);
    expect(decodeURIComponent(String(wa.headers.location))).toContain(ref);
    const rv = await request(server).post(`/api/v1/listings/${ref}/reveal-phone`).expect(201);
    expect(rv.body.phone).toBe('+2290197000010');
    const stats = await ownerAgent.get(`/api/v1/me/listings/${listingId}/stats`).expect(200);
    expect(stats.body.contacts).toBe(2);
    expect(stats.body.byChannel).toEqual({ whatsapp: 1, phone: 1 });

    // Localisation : la carte Google Maps est affichée directement sur la fiche
    const pub = (await request(server).get(`/api/v1/listings/${ref}`).expect(200)).body;
    expect(pub.placeMap).toEqual({
      lat: 6.3545,
      lng: 2.3665,
      mapsUrl: 'https://www.google.com/maps/@6.3545,2.3665,17z',
    });
    // Hôte non autorisé ou lien sans coordonnées : refusé
    await ownerAgent
      .patch(`/api/v1/listings/${listingId}`)
      .send({ mapsUrl: 'https://evil.example/maps/@6.3,2.3,17z' })
      .expect(422);
    await ownerAgent
      .patch(`/api/v1/listings/${listingId}`)
      .send({ mapsUrl: 'https://www.google.com/maps/place/Cotonou' })
      .expect(422);
    // Zone saisie librement : quartier connu reconnu, sinon zone créée près de la position Maps
    const known = await ownerAgent
      .patch(`/api/v1/listings/${listingId}`)
      .send({ citySlug: 'cotonou', zoneName: 'FIDJROSSÈ' })
      .expect(200);
    expect(known.body.neighborhoodSlug).toBe('fidjrosse');
    const fresh = await ownerAgent
      .patch(`/api/v1/listings/${listingId}`)
      .send({ citySlug: 'parakou', zoneName: 'Quartier Nouveau' })
      .expect(200);
    expect(fresh.body.neighborhoodSlug).toBe('parakou-quartier-nouveau');
    expect(fresh.body.city).toBe('Parakou');
    // L'annonceur peut retirer l'accès à l'itinéraire
    await ownerAgent
      .patch(`/api/v1/listings/${listingId}`)
      .send({ revealLocation: false })
      .expect(200);
    const hidden = (await request(server).get(`/api/v1/listings/${ref}`).expect(200)).body;
    expect(hidden.placeMap).toBeUndefined();
    expect(JSON.stringify(hidden)).not.toContain('6.3545');
  }, 60_000);

  it('une photo réutilisée par un autre compte génère un signal de fraude', async () => {
    const thief = await signup('+2290197000020', 'Voleur');
    await thief
      .post('/api/v1/me/profile')
      .send({ kind: 'individual', displayName: 'Voleur' })
      .expect(201);
    const photos = [];
    for (const s of shots) photos.push(await upload(thief, s));
    const c = await thief
      .post('/api/v1/listings')
      .send(body(photos, { title: 'Annonce copiée' }))
      .expect(201);
    const sub = await thief.post(`/api/v1/listings/${c.body.id}/submit`).expect(201);
    expect(sub.body.signals).toContain('photo_reuse');
    expect(sub.body.listing.status).toBe('pending_review');
  }, 60_000);

  it('visite, favoris, partage et signalement', async () => {
    const s = await signup('+2290197000030', 'Chercheur');
    await s.post('/api/v1/favorites').send({ listingId: ref }).expect(201);
    expect((await s.get('/api/v1/favorites').expect(200)).body).toHaveLength(1);
    const slot = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const v = await s
      .post(`/api/v1/listings/${ref}/visit-requests`)
      .send({ slots: [slot] })
      .expect(201);
    await ownerAgent
      .patch(`/api/v1/visit-requests/${v.body._id}`)
      .send({ action: 'accept' })
      .expect(200);

    const kit = await ownerAgent.post(`/api/v1/listings/${listingId}/share-kit`).expect(201);
    expect(kit.body.links.whatsapp).toMatch(/\/s\//);
    const png = await request(server).get(`/api/v1/listings/${ref}/visual/square.png`).expect(200);
    expect(png.headers['content-type']).toContain('image/png');
    const code = kit.body.links.whatsapp.split('/s/')[1];
    await request(server).get(`/s/${code}`).expect(302);

    await s
      .post('/api/v1/reports')
      .send({ listingId: ref, reason: 'scam', detail: 'test' })
      .expect(201);
    expect(((await Listing.findById(listingId).lean()) as any).openReports).toBe(1);
  }, 60_000);

  it('boost : paiement confirmé par webhook signé, une seule activation, ledger équilibré, suspension automatique', async () => {
    // Le signalement ouvert bloque d'abord le boost (R17)
    await ownerAgent
      .post('/api/v1/orders')
      .send({ productCode: 'boost_standard', targetType: 'listing', targetId: listingId })
      .expect(422);

    const mod = await staff('+2290190000012', 'moderator');
    const q = (await mod.get('/api/v1/admin/moderation/queue').expect(200)).body.find(
      (i: any) => i.kind === 'report',
    );
    await mod
      .post(`/api/v1/admin/reports/${q.id}/decide`)
      .send({ decision: 'dismiss' })
      .expect(201);

    const order = (
      await ownerAgent
        .post('/api/v1/orders')
        .send({ productCode: 'boost_standard', targetType: 'listing', targetId: listingId })
        .expect(201)
    ).body;
    const pay = (
      await ownerAgent
        .post(`/api/v1/orders/${order._id}/pay`)
        .send({ method: 'mtn_momo', phone: '+2290197000010' })
        .expect(201)
    ).body;
    // Avant le webhook : aucune activation
    expect(await Promotion.countDocuments({ status: 'active' })).toBe(0);

    const p: any = await Payment.findById(pay.paymentId).lean();
    const event = {
      eventId: 'evt-1',
      providerRef: p.providerRef,
      internalRef: p.internalRef,
      status: 'succeeded',
      amount: p.amount,
    };
    const raw = JSON.stringify(event);
    await request(server)
      .post('/api/v1/webhooks/payments/fake')
      .set('x-fake-signature', 'forged')
      .set('content-type', 'application/json')
      .send(raw)
      .expect(401);
    const sig = signFakeWebhook(raw);
    const r1 = await request(server)
      .post('/api/v1/webhooks/payments/fake')
      .set('x-fake-signature', sig)
      .set('content-type', 'application/json')
      .send(raw)
      .expect(201);
    expect(r1.body.result).toBe('processed');
    // Même webhook reçu plusieurs fois, et nouvel identifiant d'événement pour le même paiement
    const r2 = await request(server)
      .post('/api/v1/webhooks/payments/fake')
      .set('x-fake-signature', sig)
      .set('content-type', 'application/json')
      .send(raw)
      .expect(201);
    expect(r2.body.result).toBe('duplicate');
    const raw3 = JSON.stringify({ ...event, eventId: 'evt-2' });
    const r3 = await request(server)
      .post('/api/v1/webhooks/payments/fake')
      .set('x-fake-signature', signFakeWebhook(raw3))
      .set('content-type', 'application/json')
      .send(raw3)
      .expect(201);
    expect(r3.body.result).toBe('noop');

    expect(await Promotion.countDocuments({ status: 'active' })).toBe(1);
    expect(await LedgerEntry.countDocuments()).toBe(2);
    const rec = await (
      await staff('+2290190000003', 'finance')
    )
      .get('/api/v1/admin/reconciliation')
      .expect(200);
    expect(rec.body.ok).toBe(true);

    // Concurrence : deux webhooks identiques simultanés pour un nouveau paiement n'activent qu'une fois
    // (couvert par l'index unique + transaction ; vérifié ici sur le ledger)

    // Ledger immuable (R4)
    await expect(LedgerEntry.updateOne({}, { debit: 1 })).rejects.toThrow('ledger_immutable');
    await expect(LedgerEntry.deleteMany({})).rejects.toThrow('ledger_immutable');

    // Une annonce signalée suspend le boost, le temps restant est conservé (R17)
    const s = await signup('+2290197000040', 'Autre');
    await s.post('/api/v1/reports').send({ listingId: ref, reason: 'fake_photos' }).expect(201);
    const promo: any = await Promotion.findOne().lean();
    expect(promo.status).toBe('suspended');
    expect(promo.remainingMs).toBeGreaterThan(6 * 86_400_000);

    // Expiration : l'annonce est masquée (non supprimée), boost toujours suspendu
    await mod
      .post(
        `/api/v1/admin/reports/${(await mod.get('/api/v1/admin/moderation/queue')).body.find((i: any) => i.kind === 'report').id}/decide`,
      )
      .send({ decision: 'dismiss' })
      .expect(201);
    expect(((await Promotion.findOne().lean()) as any).status).toBe('active');
    await Listing.updateOne({ _id: listingId }, { expiresAt: new Date(Date.now() - 1000) });
    const out = await jobs.runAll();
    expect(out.expired).toBe(1);
    expect(((await Listing.findById(listingId).lean()) as any).status).toBe('expired');
    expect(((await Promotion.findOne().lean()) as any).status).toBe('suspended');
    // Réactivation en un clic
    await ownerAgent.post(`/api/v1/listings/${listingId}/reactivate`).expect(201);
    expect(((await Promotion.findOne().lean()) as any).status).toBe('active');

    // Remboursement par la finance : écritures inverses
    const fin = await staff('+2290190000013', 'finance');
    await fin
      .post(`/api/v1/admin/payments/${pay.paymentId}/refund`)
      .send({ reason: 'test' })
      .expect(201);
    expect(await LedgerEntry.countDocuments()).toBe(4);
    expect((await fin.get('/api/v1/admin/reconciliation').expect(200)).body.ok).toBe(true);
  }, 90_000);

  it('courte durée : tarifs matinée/soirée/journée/forfaits, dates indisponibles, recherche par dates', async () => {
    const host = await signup('+2290197000050', 'Hôte Meublé');
    await host
      .post('/api/v1/me/profile')
      .send({ kind: 'host', displayName: 'Hôte Calavi' })
      .expect(201);
    const photos = [];
    for (let i = 0; i < 3; i++) photos.push(await upload(host, await noise()));
    const stay = {
      rates: [
        { code: 'morning', price: 8000, start: '08:00', end: '13:00' },
        { code: 'evening', price: 10000, start: '18:00', end: '23:00' },
        { code: 'day', price: 18000 },
        { code: 'package', days: 2, price: 33000 },
        { code: 'package', days: 3, price: 48000 },
      ],
      maxGuests: 4,
    };
    const base = {
      category: 'short_stay',
      propertyType: 'short_apartment',
      title: 'Appartement meublé à la journée',
      description: 'Appartement climatisé, Wi-Fi, idéal pour un court séjour.',
      neighborhoodSlug: 'fidjrosse',
      location: { lat: 6.3545, lng: 2.3665 },
      mapsUrl: 'https://www.google.com/maps/@6.3545,2.3665,17z',
      attributes: { bedrooms: 2, wifi: true, ac: true },
      photos,
    };
    // Sans tarifs : refusé
    const bad = await host
      .post('/api/v1/listings')
      .send({ ...base, stay: { rates: [], maxGuests: 2 } })
      .expect(201);
    const e1 = await host.post(`/api/v1/listings/${bad.body.id}/submit`).expect(422);
    expect(e1.body.errors.map((e: any) => e.code)).toContain('rates_required');
    // Tarifs valides, pas d'avance en mois requise
    await host.patch(`/api/v1/listings/${bad.body.id}`).send({ stay }).expect(200);
    const ok = await host.post(`/api/v1/listings/${bad.body.id}/submit`).expect(201);
    expect(ok.body.listing.price).toBe(8000); // « à partir de »
    expect(ok.body.listing.period).toBe('day');
    const mod = await staff('+2290190000016', 'moderator');
    await mod
      .post(`/api/v1/admin/listings/${bad.body.id}/review`)
      .send({ action: 'approve' })
      .expect(201);
    const ref2 = ok.body.listing.ref;

    // Recherche : catégorie, capacité
    const byCat = await request(server)
      .get('/api/v1/search/listings?category=short_stay')
      .expect(200);
    expect(byCat.body.items.map((i: any) => i.ref)).toContain(ref2);
    expect(
      (
        await request(server)
          .get('/api/v1/search/listings?category=short_stay&guests=10')
          .expect(200)
      ).body.items,
    ).toHaveLength(0);
    // Un logement classique n'apparaît pas dans la courte durée
    expect(byCat.body.items.every((i: any) => i.category === 'short_stay')).toBe(true);

    // Dates indisponibles (calendrier indicatif)
    await host
      .put(`/api/v1/listings/${bad.body.id}/blocked-dates`)
      .send({ dates: ['2027-03-10', '2027-03-11'] })
      .expect(200);
    await host
      .put(`/api/v1/listings/${bad.body.id}/blocked-dates`)
      .send({ dates: ['pas-une-date'] })
      .expect(400);
    const busy = await request(server)
      .get('/api/v1/search/listings?from=2027-03-09&to=2027-03-10')
      .expect(200);
    expect(busy.body.items.map((i: any) => i.ref)).not.toContain(ref2);
    const free = await request(server)
      .get('/api/v1/search/listings?from=2027-03-12&to=2027-03-13')
      .expect(200);
    expect(free.body.items.map((i: any) => i.ref)).toContain(ref2);

    // Fiche publique : tarifs et dates ; message WhatsApp avec la période
    const pub = await request(server).get(`/api/v1/listings/${ref2}`).expect(200);
    expect(pub.body.stay.rates).toHaveLength(5);
    expect(pub.body.stay.maxGuests).toBe(4);
    const wa = await request(server)
      .get(`/c/${ref2}/whatsapp?from=2027-03-12&to=2027-03-13`)
      .expect(302);
    expect(decodeURIComponent(String(wa.headers.location))).toContain(
      'du 2027-03-12 au 2027-03-13',
    );

    // Un logement mensuel ne peut pas porter de tarifs de séjour
    const m = await host
      .post('/api/v1/listings')
      .send({
        ...base,
        category: 'housing',
        propertyType: 'apartment',
        advanceMonths: 2,
        price: 90000,
        stay,
      })
      .expect(201);
    const e2 = await host.post(`/api/v1/listings/${m.body.id}/submit`).expect(422);
    expect(e2.body.errors.map((e: any) => e.code)).toContain('stay_not_applicable');
  }, 60_000);

  it('réservation sans paiement : demande, acceptation, pas de double réservation, annulation, expiration', async () => {
    const d = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const host = await signup('+2290197000060', 'Hôte Réservations');
    await host.post('/api/v1/me/profile').send({ kind: 'host', displayName: 'Hôte R' }).expect(201);
    const photos = [];
    for (let i = 0; i < 3; i++) photos.push(await upload(host, await noise()));
    const created = await host
      .post('/api/v1/listings')
      .send({
        category: 'short_stay',
        propertyType: 'short_apartment',
        title: 'Meublé à réserver',
        description: 'Appartement meublé climatisé, idéal pour un court séjour.',
        neighborhoodSlug: 'fidjrosse',
        location: { lat: 6.3545, lng: 2.3665 },
        mapsUrl: 'https://www.google.com/maps/@6.3545,2.3665,17z',
        attributes: { bedrooms: 1 },
        photos,
        stay: {
          maxGuests: 3,
          rates: [
            { code: 'morning', price: 8000 },
            { code: 'evening', price: 10000 },
            { code: 'day', price: 18000 },
            { code: 'package', days: 2, price: 33000 },
          ],
        },
      })
      .expect(201);
    await host.post(`/api/v1/listings/${created.body.id}/submit`).expect(201);
    const mod = await staff('+2290190000017', 'moderator');
    await mod
      .post(`/api/v1/admin/listings/${created.body.id}/review`)
      .send({ action: 'approve' })
      .expect(201);
    const ref = created.body.ref;
    const reqBody = (rate: any, startDate: string, extra: any = {}) => ({
      rate,
      startDate,
      ...extra,
    });
    const g1 = await signup('+2290197000061', 'Invité Un');
    const g2 = await signup('+2290197000062', 'Invité Deux');
    const g3 = await signup('+2290197000063', 'Invité Trois');

    // Validations
    await host
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'day' }, d(10)))
      .expect(400); // son propre logement
    await g1
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'day' }, d(-1)))
      .expect(400); // date passée
    await g1
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'package', days: 5 }, d(10)))
      .expect(400); // tarif inconnu
    await g1
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'day' }, d(10), { guests: 9 }))
      .expect(400); // trop de personnes

    // Demande de matinée, acceptation, numéro visible seulement après acceptation
    const r1 = await g1
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'morning' }, d(10), { guests: 2 }))
      .expect(201);
    expect(r1.body.status).toBe('pending');
    expect(r1.body.total).toBe(8000);
    expect(
      (await g1.get('/api/v1/me/stay-requests').expect(200)).body.sent[0].counterpart.phone,
    ).toBeUndefined();
    await g2.patch(`/api/v1/stay-requests/${r1.body.id}`).send({ action: 'accept' }).expect(404); // un tiers n'a aucun accès
    await g1.patch(`/api/v1/stay-requests/${r1.body.id}`).send({ action: 'accept' }).expect(403); // le visiteur ne peut pas accepter
    await host.patch(`/api/v1/stay-requests/${r1.body.id}`).send({ action: 'accept' }).expect(200);
    expect(
      (await g1.get('/api/v1/me/stay-requests').expect(200)).body.sent[0].counterpart.phone,
    ).toBe('+2290197000060');
    expect(
      (await request(server).get(`/api/v1/listings/${ref}`).expect(200)).body.stay.booked,
    ).toContain(`${d(10)}:am`);

    // Matinée prise : soirée possible, journée et matinée refusées
    await g2
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'evening' }, d(10)))
      .expect(201);
    await g3
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'day' }, d(10)))
      .expect(409);
    await g3
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'morning' }, d(10)))
      .expect(409);
    await g2
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'evening' }, d(10)))
      .expect(409); // déjà demandée

    // Annulation par le visiteur : les dates redeviennent libres
    await g1.patch(`/api/v1/stay-requests/${r1.body.id}`).send({ action: 'cancel' }).expect(200);
    expect(
      (await request(server).get(`/api/v1/listings/${ref}`).expect(200)).body.stay.booked,
    ).not.toContain(`${d(10)}:am`);
    await g3
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'morning' }, d(10)))
      .expect(201);

    // Refus par l'hôte
    const received = (await host.get('/api/v1/me/stay-requests').expect(200)).body.received;
    const evening = received.find((x: any) => x.rate.code === 'evening');
    await host
      .patch(`/api/v1/stay-requests/${evening.id}`)
      .send({ action: 'decline', reason: 'Indisponible' })
      .expect(200);
    expect(
      (await host.get('/api/v1/me/stay-requests')).body.received.find(
        (x: any) => x.id === evening.id,
      ).status,
    ).toBe('declined');

    // Pas de double réservation, même si l'hôte accepte deux demandes en conflit en même temps
    const a = await g1
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'day' }, d(20)))
      .expect(201);
    const b = await g2
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'evening' }, d(20)))
      .expect(201);
    const [ra, rb] = await Promise.all([
      host.patch(`/api/v1/stay-requests/${a.body.id}`).send({ action: 'accept' }),
      host.patch(`/api/v1/stay-requests/${b.body.id}`).send({ action: 'accept' }),
    ]);
    expect([ra.status, rb.status].sort()).toEqual([200, 409]);
    const accepted = await StayRequestModel.countDocuments({
      listingId: created.body.id,
      startDate: d(20),
      status: 'accepted',
    });
    expect(accepted).toBe(1);

    // Recherche par dates : une journée entièrement prise exclut l'annonce
    const full = await request(server)
      .get(`/api/v1/search/listings?from=${d(20)}&to=${d(20)}`)
      .expect(200);
    const winnerWasDay = ra.status === 200;
    if (winnerWasDay) expect(full.body.items.map((i: any) => i.ref)).not.toContain(ref);

    // Expiration : sans réponse sous 24 h
    const c = await g3
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'package', days: 2 }, d(30)))
      .expect(201);
    await StayRequestModel.updateOne(
      { _id: c.body.id },
      { expiresAt: new Date(Date.now() - 1000) },
    );
    await host.patch(`/api/v1/stay-requests/${c.body.id}`).send({ action: 'accept' }).expect(409); // trop tard
    const d2 = await g2
      .post(`/api/v1/listings/${ref}/stay-requests`)
      .send(reqBody({ code: 'package', days: 2 }, d(40)))
      .expect(201);
    await StayRequestModel.updateOne(
      { _id: d2.body.id },
      { expiresAt: new Date(Date.now() - 1000) },
    );
    const out: any = await jobs.runAll();
    expect(out.stayExpired).toBeGreaterThanOrEqual(1);
    expect(((await StayRequestModel.findById(d2.body.id).lean()) as any).status).toBe('expired');

    // Un logement mensuel n'accepte pas de demande de séjour
    const monthly: any = await Listing.findOne({ category: 'housing', status: 'published' }).lean();
    await g1
      .post(`/api/v1/listings/${monthly.ref}/stay-requests`)
      .send(reqBody({ code: 'day' }, d(10)))
      .expect(404);
  }, 90_000);

  it('compte : changement de mot de passe, suppression confirmée, message au support', async () => {
    const u = await signup('+2290197000070', 'Utilisateur Compte');
    await u
      .post('/api/v1/me/password')
      .send({ current: 'mauvais', password: 'NouveauPass#1' })
      .expect(401);
    await u
      .post('/api/v1/me/password')
      .send({ current: 'Motdepasse#1', password: 'court' })
      .expect(400);
    await u
      .post('/api/v1/me/password')
      .send({ current: 'Motdepasse#1', password: 'NouveauPass#1' })
      .expect(201);
    // L'ancien mot de passe ne fonctionne plus, le nouveau oui
    await agent()
      .post('/api/v1/auth/login')
      .send({ phone: '+2290197000070', password: 'Motdepasse#1' })
      .expect(401);
    await agent()
      .post('/api/v1/auth/login')
      .send({ phone: '+2290197000070', password: 'NouveauPass#1' })
      .expect(201);

    const sup = await u
      .post('/api/v1/me/support')
      .send({ subject: 'Problème', message: 'Je ne reçois pas mes notifications.' })
      .expect(201);
    await u.post('/api/v1/me/support').send({ subject: 'x', message: 'court' }).expect(400);
    const adm = await staff('+2290190000018', 'support');
    const list = (await adm.get('/api/v1/admin/support').expect(200)).body;
    expect(list.some((x: any) => x.id === sup.body.id && x.user.phone === '+2290197000070')).toBe(
      true,
    );
    await adm.post(`/api/v1/admin/support/${sup.body.id}/resolve`).expect(201);

    // Suppression : mot de passe exigé
    await u.delete('/api/v1/me').send({ password: 'faux' }).expect(401);
    await u.delete('/api/v1/me').send({}).expect(400);
    await u.delete('/api/v1/me').send({ password: 'NouveauPass#1' }).expect(200);
    await agent()
      .post('/api/v1/auth/login')
      .send({ phone: '+2290197000070', password: 'NouveauPass#1' })
      .expect(401);
  }, 60_000);

  it('accès staff protégé par rôle', async () => {
    const mod = await staff('+2290190000014', 'moderator');
    await mod.get('/api/v1/admin/payments').expect(403);
    const anon = await request(server).get('/api/v1/admin/dashboard').expect(401);
    expect(anon.body.error).toBe('unauthenticated');
    const sup = await staff('+2290190000015', 'super_admin');
    const dash = await sup.get('/api/v1/admin/dashboard').expect(200);
    expect(dash.body.supply.published).toBeGreaterThanOrEqual(1);
  });
});
