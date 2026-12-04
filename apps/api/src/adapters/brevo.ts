import type { EmailProvider } from './adapters';

/**
 * Envoi d'e-mails transactionnels via Brevo.
 * Documentation : POST https://api.brevo.com/v3/smtp/email, clé dans l'en-tête `api-key`,
 * corps { sender, to[], subject, htmlContent, textContent } ; réponse 201 avec un messageId.
 */
export class BrevoEmailProvider implements EmailProvider {
  readonly configured = true;

  constructor(
    private readonly apiKey: string = process.env.BREVO_API_KEY ?? '',
    private readonly sender: { email: string; name: string } = {
      email: process.env.BREVO_SENDER_EMAIL ?? '',
      name: process.env.BREVO_SENDER_NAME || 'Chez Nous',
    },
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(input: { to: string; subject: string; html: string }): Promise<void> {
    const res = await this.fetchFn('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': this.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: this.sender,
        to: [{ email: input.to }],
        subject: input.subject,
        htmlContent: input.html,
        textContent: input.html
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      // Le message d'erreur de Brevo ne contient pas la clé ; on le garde pour le diagnostic.
      const detail = (await res.text().catch(() => '')).slice(0, 200);
      throw new Error(`brevo_${res.status}${detail ? `: ${detail}` : ''}`);
    }
  }
}
