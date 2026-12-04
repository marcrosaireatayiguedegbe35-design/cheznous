'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Première ouverture de l'application installée (PWA) : écran d'accueil doré, une seule fois. */
export function WelcomeRedirect() {
  const router = useRouter();
  useEffect(() => {
    try {
      const standalone = window.matchMedia('(display-mode: standalone)').matches;
      if (standalone && !localStorage.getItem('plateforme.welcomed'))
        router.replace('/fr/bienvenue');
    } catch {
      /* stockage indisponible : on reste sur l'accueil */
    }
  }, [router]);
  return null;
}
