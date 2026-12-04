import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'accent' | 'ghost';
};

/** Bouton : cible tactile >= 44 px, anneau de focus visible. */
export function Button({ variant = 'primary', className, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex min-h-touch min-w-touch items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold transition-opacity disabled:opacity-50',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        variant === 'primary' && 'bg-brand text-brand-fg',
        variant === 'accent' && 'bg-accent text-accent-fg',
        variant === 'secondary' && 'border border-line bg-surface text-ink',
        variant === 'ghost' && 'text-brand',
        className,
      )}
    />
  );
}

/** Badge factuel (pastille) : décrit ce qui a été vérifié, jamais une garantie (R9). */
export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      {...props}
      className={cx(
        'inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand',
        className,
      )}
    />
  );
}

/** Bandeau d'avertissement (ex. R7 : « Ne payez jamais avant d'avoir visité »). */
export function Notice({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="note"
      {...props}
      className={cx('rounded-2xl bg-warn-bg px-4 py-3 text-base text-warn', className)}
    />
  );
}

const PATHS: Record<string, ReactNode> = {
  home: <path d="M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10M10 19.5v-5h4v5" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
  heart: (
    <path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10C19.5 15.6 12 20 12 20Z" />
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.7" />
      <path d="M4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5" />
    </>
  ),
  bed: (
    <path d="M3 18V7M3 14h18v4M21 14v-2.5A2.5 2.5 0 0 0 18.5 9H11v5M6.5 12a1.5 1.5 0 1 0 0-.1" />
  ),
  bath: (
    <path d="M4 12h16v2.5A4.5 4.5 0 0 1 15.5 19h-7A4.5 4.5 0 0 1 4 14.5V12ZM7 12V6.5A2.5 2.5 0 0 1 11 4.8M7 19l-1 2M17 19l1 2" />
  ),
  area: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  phone: (
    <path d="M6.6 4h3l1.5 4-2 1.3a11 11 0 0 0 5.6 5.6l1.3-2 4 1.5v3A2 2 0 0 1 18 19C10.8 19 5 13.2 5 6a2 2 0 0 1 1.6-2Z" />
  ),
  chat: <path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12Z" />,
  share: (
    <>
      <circle cx="6" cy="12" r="2.2" />
      <circle cx="17.5" cy="6" r="2.2" />
      <circle cx="17.5" cy="18" r="2.2" />
      <path d="m8 11 7.5-4M8 13l7.5 4" />
    </>
  ),
  back: <path d="m14.5 5-7 7 7 7" />,
  filter: <path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4" />,
  pin: (
    <>
      <path d="M12 21s6.5-5.8 6.5-11A6.5 6.5 0 0 0 5.5 10C5.5 15.2 12 21 12 21Z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  chevron: <path d="m9 5 7 7-7 7" />,
  bell: <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2ZM10 21h4" />,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  map: <path d="M9 4 3.5 6v14L9 18m0-14 6 2m-6-2v14m6-12 5.5-2v14L15 20m0-14v14" />,
  shield: <path d="M12 3.5 5 6v5.5c0 4.2 3 7.5 7 9 4-1.5 7-4.8 7-9V6l-7-2.5Zm-2.5 8.5 2 2 3.5-4" />,
  sofa: (
    <path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v4H3v-4ZM6 17v2M18 17v2" />
  ),
  water: <path d="M12 3.5s6 6 6 10.5a6 6 0 0 1-12 0C6 9.5 12 3.5 12 3.5Z" />,
  bolt: <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" />,
  fence: <path d="M5 20V8l2-2 2 2v12M11 20V8l2-2 2 2v12M17 20V8l2-2M3 20h18M3 13h18" />,
  settings: (
    <path d="M10.3 4.3c.4-1.8 2.9-1.8 3.4 0a1.7 1.7 0 002.6 1.1c1.5-.9 3.3.8 2.4 2.4a1.7 1.7 0 001.1 2.6c1.8.4 1.8 2.9 0 3.4a1.7 1.7 0 00-1.1 2.6c.9 1.5-.8 3.3-2.4 2.4a1.7 1.7 0 00-2.6 1.1c-.4 1.8-2.9 1.8-3.4 0a1.7 1.7 0 00-2.6-1.1c-1.5.9-3.3-.8-2.4-2.4a1.7 1.7 0 00-1.1-2.6c-1.8-.4-1.8-2.9 0-3.4a1.7 1.7 0 001.1-2.6c-.9-1.5.8-3.3 2.4-2.4 1 .6 2.3.1 2.6-1.1zM9 12a3 3 0 106 0 3 3 0 00-6 0" />
  ),
  lock: <path d="M6 11h12v9H6v-9Zm3 0V8a3 3 0 0 1 6 0v3M12 15v2" />,
  logout: <path d="M9 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H9M16 8l4 4-4 4M20 12H9" />,
  download: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />,
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" />
    </>
  ),
  trash: <path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10 11v5M14 11v5" />,
  down: <path d="m6 9 6 6 6-6" />,
  building: <path d="M5 20V5h9v15M14 9h5v11M3 20h18M8 9h2M8 13h2M8 17h2M17 13h.01M17 17h.01" />,
  inquiry: <path d="M7 4h10l2 2v14H5V6l2-2ZM9 10h6M9 14h6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  mail: <path d="M4 6h16v12H4V6Zm0 1.5 8 5.5 8-5.5" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
};

export type IconName = keyof typeof PATHS;

/** Icônes de trait (24 px), héritent de la couleur du texte. */
export function Icon({
  name,
  size = 22,
  className,
  label,
  fill,
}: {
  name: IconName;
  size?: number;
  className?: string;
  label?: string;
  fill?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      fillRule={fill ? 'evenodd' : undefined}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {PATHS[name]}
    </svg>
  );
}
