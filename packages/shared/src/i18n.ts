import fr from './messages/fr.json';

export type Locale = 'fr' | 'en';
export const DEFAULT_LOCALE: Locale = 'fr';
export const SUPPORTED_LOCALES: Locale[] = ['fr'];

type Messages = Record<string, string>;

export const MESSAGES: Partial<Record<Locale, Messages>> = { fr };

export function isLocale(value: string): value is Locale {
  return (SUPPORTED_LOCALES as string[]).includes(value);
}

export type Translator = (key: string, params?: Record<string, string | number>) => string;

/** Traducteur avec repli sur la langue par défaut ; une clé manquante renvoie la clé. */
export function createTranslator(locale: Locale): Translator {
  const table = MESSAGES[locale] ?? {};
  const fallback = MESSAGES[DEFAULT_LOCALE] ?? {};
  return (key, params) => {
    const template = table[key] ?? fallback[key] ?? key;
    return template.replace(/\{(\w+)\}/g, (_m, name: string) =>
      params && name in params ? String(params[name]) : `{${name}}`,
    );
  };
}
