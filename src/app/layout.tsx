import type { Metadata } from 'next'
import { Analytics } from '@/components/Analytics'
import './globals.css'

export const metadata: Metadata = {
  title: 'Alexander Grant | Software and Marketing for Studios and Stores',
  description: 'Booking software built to fit class studios, and ads, search and email for independent stores. One person, measured against your sales.',
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Local runs and preview deployments would otherwise send page views to the live property.
  const gaId = process.env.VERCEL_ENV === 'production' ? process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID : undefined
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Besley:ital,wght@0,400;0,600;0,700;1,400&family=Libre+Franklin:wght@400;600&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/css2?family=Imbue:opsz,wght@10..100,100..900&family=Commissioner:wght@400..700&display=swap" rel="stylesheet" />
      </head>
      <body>
        {children}
        {gaId && <Analytics gaId={gaId} />}
      </body>
    </html>
  )
}
