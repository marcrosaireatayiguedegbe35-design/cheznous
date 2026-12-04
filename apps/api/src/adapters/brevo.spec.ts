import { BrevoEmailProvider } from './brevo';
import { parseEnv } from '../core/env';

const sender = { email: 'noreply@cheznous.test', name: 'Chez Nous' };

describe('BrevoEmailProvider', () => {
  it("appelle l'API Brevo avec la clé, l'expéditeur et le destinataire", async () => {
    const fetchFn = jest.fn(async () => new Response('{"messageId":"<1@x>"}', { status: 201 }));
    const p = new BrevoEmailProvider('cle-secrete', sender, fetchFn as unknown as typeof fetch);
    await p.send({ to: 'a@b.fr', subject: 'Sujet', html: '<p>Code <b>123456</b></p>' });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe('cle-secrete');
    const body = JSON.parse(init.body as string);
    expect(body.sender).toEqual(sender);
    expect(body.to).toEqual([{ email: 'a@b.fr' }]);
    expect(body.subject).toBe('Sujet');
    expect(body.htmlContent).toContain('123456');
    expect(body.textContent).toBe('Code 123456');
  });

  it("échoue sans exposer la clé quand Brevo refuse l'envoi", async () => {
    const fetchFn = jest.fn(
      async () => new Response('{"message":"Key not found"}', { status: 401 }),
    );
    const p = new BrevoEmailProvider('cle-secrete', sender, fetchFn as unknown as typeof fetch);
    const err = await p.send({ to: 'a@b.fr', subject: 's', html: 'x' }).catch((e) => e);
    expect(String(err.message)).toContain('brevo_401');
    expect(String(err.message)).not.toContain('cle-secrete');
  });
});

describe('configuration e-mail', () => {
  it('exige la clé et l’expéditeur avec EMAIL_PROVIDER=brevo', () => {
    expect(() => parseEnv({ EMAIL_PROVIDER: 'brevo' })).toThrow(/BREVO_API_KEY/);
    expect(
      parseEnv({
        EMAIL_PROVIDER: 'brevo',
        BREVO_API_KEY: 'k',
        BREVO_SENDER_EMAIL: 'noreply@cheznous.test',
      }).EMAIL_PROVIDER,
    ).toBe('brevo');
  });
  it('reste en « fake » par défaut', () => {
    expect(parseEnv({}).EMAIL_PROVIDER).toBe('fake');
  });
});
