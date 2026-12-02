import type { Metadata, Viewport } from 'next';
import { Inter, Outfit } from 'next/font/google';
import { Toaster } from 'sonner';
import { GoogleTag } from '@/components/GoogleTag';
import { ChatWidget } from '@/components/ChatWidget';
import { PwaBoot } from '@/components/InstallApp';
import { PWA_HEAD_SCRIPT } from '@/lib/pwa';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const outfit = Outfit({ subsets: ['latin'], weight: ['500', '600', '700', '800'], variable: '--font-outfit' });

const DESC = 'Acesso remoto e gestão de TVs, TV Boxes, celulares e computadores em tempo real, de qualquer lugar. Veja a tela ao vivo, controle com mouse e teclado, faça manutenção em massa e auditoria completa — sem abrir portas e sem visita técnica.';

export const metadata: Metadata = {
  title: { default: 'NodeGate — Acesso remoto e gestão de aparelhos', template: '%s · NodeGate' },
  description: DESC,
  metadataBase: new URL('https://nodegate.com.br'),
  applicationName: 'NodeGate',
  authors: [{ name: 'NodeGate' }],
  creator: 'NodeGate',
  publisher: 'NodeGate',
  keywords: [
    'acesso remoto', 'controle remoto', 'gestão de dispositivos', 'gerenciamento de TV Box',
    'acesso remoto Android TV', 'acesso remoto Windows', 'sinalização digital', 'gestão de frota de telas',
    'suporte remoto', 'MDM', 'acesso não assistido', 'NodeGate',
  ],
  alternates: { canonical: '/' },
  icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', type: 'image/png', sizes: '192x192' }], apple: { url: '/apple-touch-icon.png', sizes: '180x180' } },
  manifest: '/site.webmanifest',
  // App instalado no iPhone (Adicionar à Tela de Início): tela cheia, barra de status escura.
  appleWebApp: { capable: true, title: 'NodeGate', statusBarStyle: 'black' },
  formatDetection: { telephone: false },
  openGraph: {
    type: 'website', locale: 'pt_BR', url: 'https://nodegate.com.br', siteName: 'NodeGate',
    title: 'NodeGate — Acesso remoto e gestão de aparelhos', description: DESC,
    images: [{ url: '/og.jpg', width: 1200, height: 630, alt: 'NodeGate — acesso remoto para todas as suas telas' }],
  },
  twitter: {
    card: 'summary_large_image', title: 'NodeGate — Acesso remoto e gestão de aparelhos', description: DESC, images: ['/og.jpg'],
  },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  category: 'technology',
};

export const viewport: Viewport = {
  themeColor: '#050a1a',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const JSONLD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization', '@id': 'https://nodegate.com.br/#org', name: 'NodeGate', url: 'https://nodegate.com.br',
      logo: 'https://nodegate.com.br/icon.png', email: 'contato@nodegate.com.br', areaServed: 'BR',
    },
    {
      '@type': 'WebSite', '@id': 'https://nodegate.com.br/#site', url: 'https://nodegate.com.br', name: 'NodeGate',
      inLanguage: 'pt-BR', publisher: { '@id': 'https://nodegate.com.br/#org' },
    },
    {
      '@type': 'SoftwareApplication', name: 'NodeGate', applicationCategory: 'BusinessApplication',
      operatingSystem: 'Android, Android TV, Windows', url: 'https://nodegate.com.br',
      description: DESC,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL', description: 'Teste grátis por 5 dias' },
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${outfit.variable}`}>
      <head>
        {/* Convite de instalação do app: chega antes do React, então é guardado aqui. */}
        <script dangerouslySetInnerHTML={{ __html: PWA_HEAD_SCRIPT }} />
      </head>
      <body>
        {children}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSONLD) }} />
        <GoogleTag />
        <ChatWidget />
        <PwaBoot />
        <Toaster theme="dark" position="bottom-right" richColors closeButton toastOptions={{ style: { background: '#0b1430', border: '1px solid #1c2a55' } }} />
      </body>
    </html>
  );
}
