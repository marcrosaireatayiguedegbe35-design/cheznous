import { createHash, randomUUID } from 'node:crypto';
import type { MediaStorageProvider } from './adapters';

const EXCLUDED = ['file', 'cloud_name', 'resource_type', 'api_key', 'signature'];

/**
 * Signature Cloudinary (doc « Authentication signatures ») : paramètres envoyés, hors
 * file / cloud_name / resource_type / api_key, triés par nom, joints en « nom=valeur » par « & »,
 * puis le secret API est ajouté SANS séparateur ; empreinte SHA-1 (défaut) ou SHA-256 en hexadécimal.
 */
export function signCloudinaryParams(
  params: Record<string, string | number | boolean | undefined>,
  secret: string,
  algorithm: 'sha1' | 'sha256' = 'sha1',
): string {
  const base = Object.entries(params)
    .filter(([k, v]) => !EXCLUDED.includes(k) && v !== undefined && v !== '')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return createHash(algorithm)
    .update(base + secret)
    .digest('hex');
}

/** Formats acceptés à l'envoi (appliqués par la signature : un client ne peut pas les modifier). */
export const ALLOWED_FORMATS = 'jpg,png,webp';

export class CloudinaryMediaStorage implements MediaStorageProvider {
  readonly kind = 'direct' as const;
  private readonly cloud: string;
  private readonly apiKey: string;
  private readonly secret: string;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
      throw new Error(
        'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY et CLOUDINARY_API_SECRET sont requis',
      );
    }
    this.cloud = env.CLOUDINARY_CLOUD_NAME;
    this.apiKey = env.CLOUDINARY_API_KEY;
    this.secret = env.CLOUDINARY_API_SECRET;
  }

  get cloudName() {
    return this.cloud;
  }

  /**
   * Envoi signé direct depuis le navigateur : le secret ne quitte jamais le serveur.
   * `folder` sert de préfixe de public_id (fonctionne en mode de dossiers fixe ou dynamique).
   * La signature est valable une heure.
   */
  async createUploadSignature(input: { folder: string }) {
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `${input.folder}/${randomUUID()}`;
    const toSign = { allowed_formats: ALLOWED_FORMATS, public_id: publicId, timestamp };
    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${this.cloud}/image/upload`,
      api_key: this.apiKey,
      timestamp,
      signature: signCloudinaryParams(toSign, this.secret),
      public_id: publicId,
      allowed_formats: ALLOWED_FORMATS,
    };
  }

  /** URL de livraison : format et compression automatiques, largeur limitée. */
  getUrl(publicId: string, opts: { width: number }): string {
    return `https://res.cloudinary.com/${this.cloud}/image/upload/f_auto,q_auto,c_limit,w_${opts.width}/${publicId}`;
  }

  /** Petite version (PNG) servant au calcul de l'empreinte perceptuelle côté serveur. */
  hashSourceUrl(publicId: string): string {
    return `https://res.cloudinary.com/${this.cloud}/image/upload/c_fill,w_256,h_256/${publicId}.png`;
  }

  ownsUrl(url: string): boolean {
    return url.startsWith(`https://res.cloudinary.com/${this.cloud}/`);
  }

  /** Supprime l'image et invalide le cache du CDN (paramètre `invalidate` de la doc « destroy »). */
  async delete(publicId: string): Promise<void> {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams(
      { invalidate: 'true', public_id: publicId, timestamp },
      this.secret,
    );
    const body = new URLSearchParams({
      public_id: publicId,
      invalidate: 'true',
      timestamp: String(timestamp),
      api_key: this.apiKey,
      signature,
    });
    const res = await fetch(`https://api.cloudinary.com/v1_1/${this.cloud}/image/destroy`, {
      method: 'POST',
      body,
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || json.result !== 'ok') {
      throw new Error(
        `cloudinary_destroy_failed:${res.status}:${json.result ?? json.error?.message ?? ''}`,
      );
    }
  }
}
