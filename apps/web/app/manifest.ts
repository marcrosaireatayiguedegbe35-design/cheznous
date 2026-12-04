import type { MetadataRoute } from 'next';

// PWA : manifeste de base. Icônes et service worker (hors-ligne) arrivent aux lots suivants.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Chez Nous',
    short_name: 'Chez Nous',
    start_url: '/fr',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0f766e',
    lang: 'fr',
  };
}
