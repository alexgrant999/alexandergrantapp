import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  experimental: {
    // Recap screenshots are posted to a Server Action and can be up to 2 MB. The default limit is 1 MB.
    serverActions: { bodySizeLimit: '3mb' },
  },
  // Sign in links carry a token in the path. The header covers the page's own asset requests,
  // which go out before the referrer meta tag has been read.
  async headers() {
    return [{ source: '/meet/hub/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] }]
  },
}

export default nextConfig
