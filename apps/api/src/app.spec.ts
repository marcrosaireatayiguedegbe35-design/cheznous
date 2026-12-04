import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './app.module';
import { parseEnv } from './core/env';
import { FakePaymentProvider, FakeSmsProvider, signFakeWebhook } from './adapters/fakes';

describe('API socle', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const env = parseEnv({ NODE_ENV: 'test' });
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register(env)],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health répond ok sans base de données', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'disabled' });
  });
});

describe('configuration', () => {
  it('applique les valeurs par défaut', () => {
    const env = parseEnv({});
    expect(env.PORT).toBe(4000);
    expect(env.DEFAULT_COUNTRY).toBe('BJ');
    expect(env.PAYMENT_PROVIDER).toBe('fake');
  });
  it('exige un secret de session et MongoDB en production', () => {
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow(/SESSION_SECRET/);
    expect(() => parseEnv({ NODE_ENV: 'production', SESSION_SECRET: 'x'.repeat(32) })).toThrow(
      /MONGODB_URI/,
    );
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        SESSION_SECRET: 'x'.repeat(32),
        MONGODB_URI: 'mongodb://localhost/x',
      }),
    ).not.toThrow();
  });
});

describe('adaptateurs fictifs', () => {
  it("le SMS fictif enregistre le message sans l'envoyer", async () => {
    const sms = new FakeSmsProvider();
    await sms.send('+2290197123456', 'Code 123456');
    expect(sms.sent).toHaveLength(1);
  });

  it('R2/R3 : le paiement fictif est idempotent et le webhook exige une signature valide', async () => {
    const pay = new FakePaymentProvider();
    const input = {
      internalRef: 'ORD-1',
      idempotencyKey: 'key-1',
      amount: 5000,
      currency: 'XOF',
      method: 'mtn_momo' as const,
    };
    const a = await pay.createPayment(input);
    const b = await pay.createPayment(input);
    expect(a.providerRef).toBe(b.providerRef);

    const body = Buffer.from(
      JSON.stringify({
        eventId: 'e1',
        providerRef: a.providerRef,
        internalRef: 'ORD-1',
        status: 'succeeded',
        amount: 5000,
      }),
    );
    expect(pay.verifyWebhook(body, { 'x-fake-signature': 'forged' })).toBeNull();
    expect(pay.verifyWebhook(body, { 'x-fake-signature': signFakeWebhook(body) })?.status).toBe(
      'succeeded',
    );
  });
});
