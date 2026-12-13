import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/nunito/wght.css'
import '@fontsource-variable/nunito/wght-italic.css'
import '@fontsource/spectral/400.css'
import '@fontsource/spectral/400-italic.css'
import '@fontsource/spectral/600.css'
import '@fontsource/spectral/600-italic.css'
import '@fontsource/spectral/700.css'
import '@fontsource/spectral/700-italic.css'
import './globals.css'
import { SmoothScrollProvider } from '@/components/SmoothScrollProvider'
import { LanguageProvider } from '@/lib/i18n'
import { NotificationProvider } from '@/hooks/NotificationContext'
import { Providers } from './providers'
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration'

export const metadata: Metadata = {
  title: 'ZekoulABia',
  description: 'Plateforme de gestion scolaire multi-établissement',
  manifest: '/manifest.json',
  // Référence directe vers public/ (fichier statique) plutôt que la convention app/icon.png —
  // cette dernière fait générer par Next.js une route dynamique dont le loader webpack casse
  // sur les chemins contenant une apostrophe (ex. "God's Grace" dans le chemin du projet) :
  // "Module parse failed: Unexpected token" au build production (voir next build --webpack).
  icons: {
    icon: '/favicon.png?v=2',
    apple: '/icons/icon-192.png?v=2',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'ZekoulABia',
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f3ec' },
    { media: '(prefers-color-scheme: dark)', color: '#121513' },
  ],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className="font-nunito antialiased" suppressHydrationWarning>
        <Providers><LanguageProvider><NotificationProvider><SmoothScrollProvider>{children}</SmoothScrollProvider></NotificationProvider></LanguageProvider></Providers>
        <ServiceWorkerRegistration />
      </body>
    </html>
  )
}
