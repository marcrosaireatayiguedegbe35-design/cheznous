import { z } from 'zod';

const providerSchema = z.enum(['fake']).default('fake');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DEFAULT_COUNTRY: z.string().length(2).default('BJ'),
    MONGODB_URI: z.string().optional(),
    REDIS_URL: z.string().optional(),
    SESSION_SECRET: z.string().optional(),
    SMS_PROVIDER: providerSchema,
    EMAIL_PROVIDER: z.enum(['fake', 'brevo']).default('fake'),
    BREVO_API_KEY: z.string().optional(),
    BREVO_SENDER_EMAIL: z.string().email().optional(),
    BREVO_SENDER_NAME: z.string().optional(),
    PAYMENT_PROVIDER: providerSchema,
    MEDIA_PROVIDER: z.enum(['fake', 'cloudinary']).default('fake'),
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.MEDIA_PROVIDER === 'cloudinary') {
      for (const k of [
        'CLOUDINARY_CLOUD_NAME',
        'CLOUDINARY_API_KEY',
        'CLOUDINARY_API_SECRET',
      ] as const) {
        if (!env[k]) {
          ctx.addIssue({
            code: 'custom',
            path: [k],
            message: `${k} est requis avec MEDIA_PROVIDER=cloudinary`,
          });
        }
      }
    }
    if (env.EMAIL_PROVIDER === 'brevo') {
      for (const k of ['BREVO_API_KEY', 'BREVO_SENDER_EMAIL'] as const) {
        if (!env[k]) {
          ctx.addIssue({
            code: 'custom',
            path: [k],
            message: `${k} est requis avec EMAIL_PROVIDER=brevo`,
          });
        }
      }
    }
    if (env.NODE_ENV === 'production') {
      if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['SESSION_SECRET'],
          message: 'SESSION_SECRET (>= 32 caractères) est obligatoire en production',
        });
      }
      if (!env.MONGODB_URI) {
        ctx.addIssue({
          code: 'custom',
          path: ['MONGODB_URI'],
          message: 'MONGODB_URI est obligatoire en production',
        });
      }
    }
  });

export type Env = z.infer<typeof schema>;

/** Valide les variables d'environnement ; échoue au démarrage avec un message clair. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuration invalide — ${details}`);
  }
  return result.data;
}
