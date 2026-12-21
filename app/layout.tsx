import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Public_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
});

const publicSans = Public_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-public-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: 'TOLITECNO - Registro y Verificación de Taxis',
  description:
    'Plataforma de registro de conductores de taxi TOLITECNO con verificación QR, carnet digital, calcomanía vehicular, ticket por WhatsApp, calificación de viajes y panel administrativo en tiempo real.',
  openGraph: {
    title: 'TOLITECNO - Registro y Verificación de Taxis',
    description:
      'Registra conductores y vehículos, genera carnet digital y calcomanía QR para puertas, comparte tickets por WhatsApp y monitorea viajes en tiempo real.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TOLITECNO - Registro y Verificación de Taxis',
    description:
      'Plataforma de registro de conductores de taxi TOLITECNO con verificación QR y seguimiento en tiempo real.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es"
      className={`${plusJakarta.variable} ${publicSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
