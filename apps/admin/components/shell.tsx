'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { ROLE_LABELS, can, type StaffUser } from '../lib/perms';
import { Ico } from './icons';

const NAV: {
  href: string;
  label: string;
  icon: Parameters<typeof Ico>[0]['name'];
  perm: string;
  group?: string;
}[] = [
  { href: '/', label: 'Tableau de bord', icon: 'chart', perm: 'dashboard', group: 'Pilotage' },
  {
    href: '/moderation',
    label: 'Modération',
    icon: 'shield',
    perm: 'moderation',
    group: 'Qualité',
  },
  { href: '/listings', label: 'Annonces', icon: 'list', perm: 'listings:read' },
  { href: '/users', label: 'Utilisateurs', icon: 'users', perm: 'users:read' },
  { href: '/support', label: 'Support', icon: 'chat', perm: 'users:read' },
  { href: '/finance', label: 'Finance', icon: 'cash', perm: 'finance', group: 'Gestion' },
  { href: '/content', label: 'Contenu et géographie', icon: 'file', perm: 'content' },
  { href: '/audit', label: "Journal d'audit", icon: 'clock', perm: '*', group: 'Sécurité' },
];

const Ctx = createContext<StaffUser | null>(null);
export const useStaff = () => useContext(Ctx);
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Marque de la plateforme (logo à remplacer par celui de la marque définitive). */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span className={`brand-mark ${className}`}>
      <Ico name="home" />
    </span>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<StaffUser | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [pop, setPop] = useState(false);
  const [q, setQ] = useState('');
  useEffect(() => {
    api('/auth/me')
      .then((r) => setMe(r.user))
      .catch(() => setMe(null));
  }, [path]);
  useEffect(() => setOpen(false), [path]);
  const items = useMemo(() => NAV.filter((n) => can(me, n.perm)), [me]);
  const dateLong = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  if (path === '/login') return <>{children}</>;
  if (me === undefined) return <p style={{ padding: '2rem', color: '#fff' }}>…</p>;
  if (!me?.staffRole) {
    if (typeof window !== 'undefined') window.location.href = '/login';
    return null;
  }
  const initials = me.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  const role = ROLE_LABELS[me.staffRole] ?? me.staffRole;
  const logout = async () => {
    await api('/auth/logout', { body: {} });
    window.location.href = '/login';
  };
  return (
    <Ctx.Provider value={me}>
      <div className={`app-shell${open ? ' nav-open' : ''}`}>
        <aside className="sidebar" aria-label="Navigation">
          <div className="sb-brand">
            <BrandMark />
            <span>
              <strong>Chez Nous</strong>
              <small>Administration</small>
            </span>
          </div>
          <nav className="side-nav">
            {items.map((n, i) => (
              <div key={n.href} style={{ display: 'contents' }}>
                {n.group && (
                  <>
                    {i > 0 && <div className="side-nav-divider" />}
                    <p className="side-nav-group">{n.group}</p>
                  </>
                )}
                <Link
                  href={n.href}
                  className={`side-nav-link${path === n.href ? ' is-active' : ''}`}
                  aria-current={path === n.href ? 'page' : undefined}
                >
                  <Ico name={n.icon} className="side-nav-ico" />
                  <span>{n.label}</span>
                </Link>
              </div>
            ))}
          </nav>
          <div className="sidebar-footer">
            <div className="user-chip">
              <span className="user-avatar" aria-hidden="true">
                {initials}
              </span>
              <span className="user-meta">
                <span className="user-name">{me.name}</span>
                <span className="user-role">{role}</span>
              </span>
              <button className="btn-logout" onClick={logout}>
                <Ico name="logout" /> Se déconnecter
              </button>
            </div>
          </div>
        </aside>
        <button
          className="sidebar-backdrop"
          aria-label="Fermer le menu"
          onClick={() => setOpen(false)}
        />
        <div className="main">
          <div className="topbar2">
            <label className="tb2-search">
              <Ico name="search" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  const hit = items.find((n) => norm(n.label).includes(norm(q)));
                  if (hit) {
                    router.push(hit.href);
                    setQ('');
                  }
                }}
                placeholder="Rechercher une page…"
                aria-label="Rechercher une page"
              />
            </label>
            {can(me, 'moderation') ? (
              <Link href="/moderation" className="tb2-bell" aria-label="File de modération">
                <Ico name="bell" />
              </Link>
            ) : (
              <span className="tb2-bell" />
            )}
            <span className="tb2-date">
              <Ico name="cal" />
              {dateLong}
            </span>
            <button
              type="button"
              className="tb2-user"
              aria-haspopup="true"
              aria-expanded={pop}
              onClick={() => setPop(!pop)}
            >
              <span className="user-avatar" aria-hidden="true">
                {initials}
              </span>
              <span className="tb2-meta">
                <strong>{me.name}</strong>
                <small>{role}</small>
              </span>
              <i className="tb2-chev" />
            </button>
            {pop && (
              <div className="pop-user">
                <button onClick={logout}>
                  <Ico name="logout" /> Se déconnecter
                </button>
              </div>
            )}
          </div>
          <div className="mobile-bar">
            <button className="nav-toggle" aria-label="Menu" onClick={() => setOpen(!open)}>
              <Ico name="menu" />
            </button>
            <span className="mobile-bar-brand">
              <BrandMark />
              Chez Nous
            </span>
            <span className="user-avatar">{initials}</span>
          </div>
          <div className="content">{children}</div>
        </div>
      </div>
    </Ctx.Provider>
  );
}

export function PageHeader({
  icon,
  title,
  subtitle,
  actions,
}: {
  icon: Parameters<typeof Ico>[0]['name'];
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <span className="page-header-ico">
        <Ico name={icon} />
      </span>
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Panel({
  icon,
  title,
  subtitle,
  tone = '',
  actions,
  children,
}: {
  icon: Parameters<typeof Ico>[0]['name'];
  title: string;
  subtitle?: string;
  tone?: '' | 'green' | 'gold' | 'sky';
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel" aria-label={title}>
      <div className="ph">
        <span className={`ph-ico${tone ? ` ph-${tone}` : ''}`}>
          <Ico name={icon} />
        </span>
        <div className="ph-txt">
          <h2 className="panel-title">{title}</h2>
          {subtitle && <p className="panel-sub">{subtitle}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export const Err = ({ m }: { m?: string | null }) =>
  m ? (
    <p role="alert" className="msg err">
      {m}
    </p>
  ) : null;
export const Ok = ({ m }: { m?: string | null }) =>
  m ? (
    <p role="status" className="msg ok">
      {m}
    </p>
  ) : null;

export function Chip({
  tone = 'mute',
  children,
}: {
  tone?: 'ok' | 'warn' | 'bad' | 'info' | 'mute';
  children: ReactNode;
}) {
  return <span className={`chip chip-${tone}`}>{children}</span>;
}

export function Kpi({
  tone,
  icon,
  label,
  value,
  sub,
}: {
  tone: 'blue' | 'green' | 'sky' | 'gold' | 'red';
  icon: Parameters<typeof Ico>[0]['name'];
  label: string;
  value: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="kc">
      <span className={`kc-ico kc-${tone}`}>
        <Ico name={icon} />
      </span>
      <div className="kc-body">
        <span className="kc-label">{label}</span>
        <span className="kc-value">{value}</span>
        {sub && <span className="kc-sub">{sub}</span>}
      </div>
    </div>
  );
}
