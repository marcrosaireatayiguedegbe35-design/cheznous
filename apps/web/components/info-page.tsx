import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@plateforme/ui';
import { PageHeader } from './page-header';

/** Modèle des pages d'information (celui de « Comment ça marche ») : en-tête, bandeau photo, contenu. */
export function InfoPage({
  title,
  img,
  icon,
  heroTitle,
  heroBody,
  children,
}: {
  title: string;
  img: string;
  icon: IconName;
  heroTitle: string;
  heroBody?: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto max-w-xl px-4 pb-6 pt-3">
      <PageHeader title={title} backHref="/fr" />
      <section className="relative mb-6 flex min-h-[220px] items-end overflow-hidden rounded-3xl bg-night p-6 text-white">
        <img
          src={img}
          alt=""
          width={900}
          height={620}
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-night/95 via-night/55 to-night/10" />
        <div className="relative">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
            <Icon name={icon} size={26} className="text-accent" />
          </span>
          <h2 className="mt-4 text-2xl font-extrabold leading-tight">{heroTitle}</h2>
          {heroBody && <p className="mt-2 text-sm text-white/85">{heroBody}</p>}
        </div>
      </section>
      {children}
    </main>
  );
}

export function InfoCard({
  icon,
  title,
  children,
}: {
  icon?: IconName;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="mb-3 rounded-2xl bg-white p-4 shadow-card">
      <div className="flex items-center gap-3">
        {icon && (
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <Icon name={icon} size={20} />
          </span>
        )}
        <h3 className="text-base font-extrabold">{title}</h3>
      </div>
      <div className="mt-2 text-sm text-muted">{children}</div>
    </section>
  );
}

export const ctaPrimary =
  'inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-gradient-to-br from-brand to-[#14664f] px-6 font-bold text-white shadow-card';
export const ctaAccent =
  'inline-flex min-h-[56px] items-center justify-center gap-2 rounded-full bg-accent px-6 font-bold text-accent-fg';

export function CtaLink({
  href,
  children,
  accent,
}: {
  href: string;
  children: ReactNode;
  accent?: boolean;
}) {
  return (
    <Link href={href} className={accent ? ctaAccent : ctaPrimary}>
      {children}
    </Link>
  );
}

/** Texte juridique simple : « ## » = titre de section, « - » = puce, ligne vide = séparation. */
export function LegalBody({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length)
      blocks.push(
        <ul key={`u${blocks.length}`} className="mb-3 list-disc pl-5 text-sm text-muted">
          {bullets.map((b, i) => (
            <li key={i} className="mb-1">
              {b}
            </li>
          ))}
        </ul>,
      );
    bullets = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('- ')) {
      bullets.push(line.slice(2));
      continue;
    }
    flush();
    if (!line) continue;
    if (line.startsWith('## '))
      blocks.push(
        <h3
          key={`h${blocks.length}`}
          className="mb-2 mt-5 text-base font-extrabold text-ink first:mt-0"
        >
          {line.slice(3)}
        </h3>,
      );
    else
      blocks.push(
        <p key={`p${blocks.length}`} className="mb-2 text-sm text-muted">
          {line}
        </p>,
      );
  }
  flush();
  return <article className="rounded-2xl bg-white p-4 shadow-card">{blocks}</article>;
}
