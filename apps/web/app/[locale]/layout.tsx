import '@plateforme/ui/tokens.css';
import '../globals.css';
import type { Metadata } from 'next';
import { Inter, Outfit } from 'next/font/google';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { createTranslator, isLocale } from '@plateforme/shared';
import { BottomNav, Footer, Header } from '../../components/header';
import { SessionProvider } from '../../lib/session';

const inter = Inter({ subsets: ['latin'], display: 'swap' });
const outfit = Outfit({ subsets: ['latin'], display: 'swap', variable: '--font-outfit' });

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  if (!isLocale(params.locale)) return {};
  const t = createTranslator(params.locale);
  return { title: t('app.name'), description: t('app.tagline') };
}

export default function RootLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: { locale: string };
}) {
  if (!isLocale(params.locale)) notFound();
  return (
    <html lang={params.locale}>
      <body className={`${inter.className} ${outfit.variable} bg-[#e6ece9]`}>
        <SessionProvider>
          <div className="relative mx-auto flex min-h-screen w-full max-w-[430px] flex-col bg-white shadow-[0_0_48px_rgba(12,40,34,0.18)]">
            <Header />
            {/* Le contenu prend toute la hauteur disponible : le pied de page reste en bas, même si la page est vide */}
            <div className="flex-1">{children}</div>
            <Footer />
            <BottomNav />
          </div>
        </SessionProvider>
      </body>
    </html>
  );
}
