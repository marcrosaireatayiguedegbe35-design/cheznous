/**
 * Interfaces des adaptateurs de services externes.
 * Aucune API de prestataire n'est inventée : les implémentations réelles seront
 * écrites à partir de la documentation officielle fournie séparément.
 */

export interface SmsProvider {
  send(to: string, message: string): Promise<void>;
}

export interface EmailProvider {
  /** Faux pour l'adaptateur fictif : en production, aucun e-mail ne partirait réellement. */
  readonly configured?: boolean;
  send(input: { to: string; subject: string; html: string }): Promise<void>;
}

export type PaymentStatus = 'pending' | 'succeeded' | 'failed';

export interface PaymentWebhookEvent {
  eventId: string; // identifiant unique de l'événement chez le prestataire (idempotence)
  providerRef: string;
  internalRef: string;
  status: PaymentStatus;
  amount: number;
}

export interface PaymentProvider {
  /** Démarre un paiement ; l'activation du service n'a lieu qu'à la confirmation du webhook (R2). */
  createPayment(input: {
    internalRef: string;
    idempotencyKey: string;
    amount: number;
    currency: string;
    method: 'mtn_momo' | 'moov_money' | 'celtiis_cash' | 'card';
    customerPhone?: string;
  }): Promise<{ providerRef: string; instructions?: string; redirectUrl?: string }>;
  /** Vérifie la signature sur le corps BRUT ; renvoie null si la signature est invalide. */
  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | undefined>,
  ): PaymentWebhookEvent | null;
  getStatus(providerRef: string): Promise<PaymentStatus>;
}

export interface MediaStorageProvider {
  /** « local » : envoi via l'API (développement) ; « direct » : envoi signé direct vers le service d'images. */
  readonly kind?: 'local' | 'direct';
  hashSourceUrl?(publicId: string): string;
  ownsUrl?(url: string): boolean;
  /** Paramètres d'envoi signé pour un envoi direct depuis le navigateur. */
  createUploadSignature(input: { folder: string }): Promise<Record<string, string | number>>;
  /** URL de livraison pour une taille donnée. */
  getUrl(publicId: string, opts: { width: number }): string;
  delete(publicId: string): Promise<void>;
}

export const SMS_PROVIDER = Symbol('SMS_PROVIDER');
export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');
export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
export const MEDIA_STORAGE_PROVIDER = Symbol('MEDIA_STORAGE_PROVIDER');
