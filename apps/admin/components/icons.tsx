import type { ReactNode } from 'react';

const P: Record<string, ReactNode> = {
  chart: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  shield: <path d="M12 3 5 6v5c0 4.5 3 7.8 7 10 4-2.2 7-5.5 7-10V6l-7-3Zm-2.5 9 2 2 3.5-4" />,
  list: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.500S14.9 16.4 15.5 20M16 5.200a3.5 3.5 0 0 1 0 6.600M18 14.800c2 .6 3.2 2.4 3.5 5.2" />
    </>
  ),
  cash: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.8" />
      <path d="M6.5 9.500v.01M17.5 14.500v.01" />
    </>
  ),
  file: <path d="M7 3h7l5 5v13H7V3Zm7 0v5h5M10 13h6M10 17h6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
  bell: <path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.5 2h-15l1.5-2ZM10 21h4" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </>
  ),
  cal: <path d="M4 7h16v13H4V7Zm0 4h16M8 3v4M16 3v4" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  logout: (
    <path d="M9 4H5.500A1.5 1.5 0 0 0 4 5.500v13A1.5 1.5 0 0 0 5.5 20H9M16 8l4 4-4 4M20 12H9" />
  ),
  home: <path d="M3 11.5 12 4l9 7.500M5.5 10v9.500h13V10M10 19.500v-5h4v5" />,
  chat: <path d="M20 12a7.5 7.5 0 0 1-11 6.600L4 20l1.4-4.600A7.5 7.5 0 1 1 20 12Z" />,
  check: <path d="m5 12.5 4.5 4.500L19 7.5" />,
  alert: <path d="M12 4 3 20h18L12 4Zm0 6v5m0 2.500v.01" />,
  map: <path d="M9 4 3.5 6v14L9 18m0-14 6 2m-6-2v14m6-12 5.5-2v14L15 20m0-14v14" />,
  share: (
    <>
      <circle cx="6" cy="12" r="2.2" />
      <circle cx="17.5" cy="6" r="2.2" />
      <circle cx="17.5" cy="18" r="2.2" />
      <path d="m8 11 7.5-4M8 13l7.5 4" />
    </>
  ),
};

/** Icônes de trait, même style que l'administration de référence. */
export function Ico({ name, className }: { name: keyof typeof P; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {P[name]}
    </svg>
  );
}
