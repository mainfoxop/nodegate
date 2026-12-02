import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/painel', '/admin', '/login', '/convite'] },
    sitemap: 'https://nodegate.com.br/sitemap.xml',
    host: 'https://nodegate.com.br',
  };
}
