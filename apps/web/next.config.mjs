const API = process.env.API_URL || 'http://localhost:4000';

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ['@plateforme/ui'],
  // L'API est servie sur la même origine : cookies de session sans CORS.
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${API}/api/:path*` },
      { source: '/media/:path*', destination: `${API}/media/:path*` },
      { source: '/c/:path*', destination: `${API}/c/:path*` },
      { source: '/s/:path*', destination: `${API}/s/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // La Content-Security-Policy complète est traitée au durcissement (lot 13).
        ],
      },
    ];
  },
};

export default nextConfig;
