import "@fontsource-variable/inter/index.css"
import { Monitor } from "@/components/monitor"
import { PwaProvider } from "@/components/pwa";
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { FirebaseClientProvider } from "@/firebase/client-provider";

export const metadata: Metadata = {
  title: 'Flux Finance - Gestão Financeira Inteligente',
  description: 'Acompanhe suas metas financeiras e seus aportes.',
  icons: { apple: '/flux-180.png', icon: '/flux.svg' },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Flux Finance',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: '#000000',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark">
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
      </head>
      <body className="font-body antialiased bg-background text-foreground min-h-screen overscroll-none">
        <FirebaseClientProvider>
          <PwaProvider>{children}</PwaProvider>
          <Monitor />
          <Toaster />
        </FirebaseClientProvider>
      </body>
    </html>
  );
}