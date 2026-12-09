import type { Metadata, Viewport } from 'next'

export const metadata: Metadata = {
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#13131a',
}

/** The page editor is a full-screen tool of its own, outside the dashboard's sidebar layout. */
export default function EditLayout({ children }: { children: React.ReactNode }) {
  return children
}
