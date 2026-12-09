import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    // Recap screenshots are posted to a Server Action and can be up to 2 MB. The default limit is 1 MB.
    serverActions: { bodySizeLimit: '3mb' },
  },
  // Sign in links carry a token in the path. The header covers the page's own asset requests,
  // which go out before the referrer meta tag has been read.
  // The meetup pages moved to their own site. Old links, including ones already emailed, keep working.
  async redirects() {
    return [
      { source: '/meet/:path*', destination: 'https://meetup.alexandergrant.app/meet/:path*', permanent: false },
      { source: '/dashboard/meetups/:path*', destination: 'https://meetup.alexandergrant.app/dashboard/meetups/:path*', permanent: false },
      { source: '/dashboard/meetups', destination: 'https://meetup.alexandergrant.app/dashboard/meetups', permanent: false },
    ]
  },
  async headers() {
    // The editor and the dashboard can only be framed by this site, which the editor's own preview needs.
    const sameOriginFrames = [
      { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    ]
    return [
      { source: '/meet/hub/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
      { source: '/edit/:path*', headers: sameOriginFrames },
      { source: '/dashboard/:path*', headers: sameOriginFrames },
    ]
  },
}

export default nextConfig
