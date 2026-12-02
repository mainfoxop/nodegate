import type { NextConfig } from 'next';

const api = process.env.API_INTERNAL_URL || 'http://localhost:4000';

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: require('node:path').join(__dirname, '../../'),
  transpilePackages: ['@nodegate/protocol'],
  poweredByHeader: false,
  // Em produção o nginx encaminha /api e /agent direto para a API; isto cobre o dev.
  // O service worker precisa sempre da versão mais nova (senão o app instalado fica preso numa antiga).
  async headers() {
    return [
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }, { key: 'Service-Worker-Allowed', value: '/' }] },
      { source: '/site.webmanifest', headers: [{ key: 'Cache-Control', value: 'no-cache' }, { key: 'Content-Type', value: 'application/manifest+json' }] },
    ];
  },
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${api}/api/:path*` },
      { source: '/agent/:path*', destination: `${api}/agent/:path*` },
    ];
  },
};

export default config;
