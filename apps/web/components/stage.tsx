'use client';
import Link from 'next/link';
import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icon, type IconName } from '@plateforme/ui';

/**
 * « Scène » plein écran : photo en arrière-plan, voile sombre, titre et formulaire en pilules.
 * Même format que les pages de complétion de profil du projet LoveLink (AuthStage),
 * aux couleurs de la plateforme.
 */
export function Stage({
  img,
  title,
  lead,
  onBack,
  backHref = '/fr',
  progress,
  children,
}: {
  img: string;
  title: string;
  lead?: string;
  onBack?: () => void;
  backHref?: string;
  progress?: { step: number; total: number; label: string };
  children: ReactNode;
}) {
  return (
    <div className="al-root">
      <div className="al-bg" style={{ backgroundImage: `url(${img})` }} aria-hidden="true" />
      <div className="al-veil" aria-hidden="true" />
      {onBack ? (
        <button type="button" className="al-close" onClick={onBack} aria-label="Retour">
          <Icon name="back" size={22} />
        </button>
      ) : (
        <Link href={backHref} className="al-close" aria-label="Fermer">
          <Icon name="close" size={22} />
        </Link>
      )}
      <main className="al-scroll">
        <div className="al-column" key={title}>
          {progress && (
            <div className="al-steps" aria-live="polite">
              {Array.from({ length: progress.total }, (_, i) => (
                <i key={i} className={i <= progress.step ? 'on' : ''} />
              ))}
              <span>{progress.label}</span>
            </div>
          )}
          <h1 className="al-title">{title}</h1>
          {lead && <p className="al-subtitle">{lead}</p>}
          {children}
        </div>
      </main>
    </div>
  );
}

/** Champ en pilule : icône à gauche, libellé au-dessus, message d'erreur dessous. */
export function Pill({
  icon,
  label,
  hint,
  error,
  children,
}: {
  icon?: IconName;
  label?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="al-group">
      {label && <span className="al-label">{label}</span>}
      <label className={`al-pill${error ? ' err' : ''}`}>
        {icon && <Icon name={icon} size={20} />}
        {children}
      </label>
      {hint && !error && <p className="al-hint">{hint}</p>}
      {error && (
        <p role="alert" className="al-err">
          {error}
        </p>
      )}
    </div>
  );
}

export const PillInput = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} />;

export function Chips<T extends string>({
  items,
  value,
  onPick,
}: {
  items: { value: T; label: string }[];
  value: T | undefined;
  onPick: (v: T) => void;
}) {
  return (
    <div className="al-chips" role="group">
      {items.map((i) => (
        <button
          key={i.value}
          type="button"
          aria-pressed={value === i.value}
          className={`al-chip${value === i.value ? ' on' : ''}`}
          onClick={() => onPick(i.value)}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

/** Bloc blanc pour les composants complexes (carte, tarifs…) posés sur la photo. */
export function StageCard({ children }: { children: ReactNode }) {
  return <section className="al-card">{children}</section>;
}

/** Liste déroulante en pilule : un appui ouvre la liste, un choix la referme. */
export function StageSelect({
  icon,
  label,
  placeholder,
  value,
  options,
  onPick,
  error,
}: {
  icon?: IconName;
  label?: string;
  placeholder: string;
  value: string | undefined;
  options: { value: string; label: string }[];
  onPick: (v: string) => void;
  error?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <div className="al-group">
      {label && <span className="al-label">{label}</span>}
      <div className="al-sel">
        <button
          type="button"
          className={`al-pill al-selbtn${error ? ' err' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {icon && <Icon name={icon} size={20} />}
          <span className={current ? '' : 'ph'}>{current?.label ?? placeholder}</span>
          <Icon name="down" size={18} />
        </button>
        {open && (
          <ul className="al-pop" role="listbox">
            {options.map((o) => (
              <li key={o.value} role="option" aria-selected={o.value === value}>
                <button
                  type="button"
                  className={o.value === value ? 'on' : ''}
                  onClick={() => {
                    onPick(o.value);
                    setOpen(false);
                  }}
                >
                  {o.label}
                  {o.value === value && <Icon name="check" size={18} />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && (
        <p role="alert" className="al-err">
          {error}
        </p>
      )}
    </div>
  );
}
