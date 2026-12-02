import type { MetadataRoute } from 'next';
import { GUIDES, SOLUTIONS } from '@/lib/marketing';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://nodegate.com.br';
  const now = new Date();
  const page = (path: string, priority: number, changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly', lastModified = now) =>
    ({ url: `${base}${path}`, lastModified, changeFrequency, priority });
  return [
    page('', 1, 'weekly'),
    page('/download', 0.9, 'weekly'),
    page('/solucoes', 0.8, 'weekly'),
    ...SOLUTIONS.map((s) => page(`/solucoes/${s.slug}`, 0.9, 'monthly')),
    page('/guias', 0.7, 'weekly'),
    ...GUIDES.map((g) => page(`/guias/${g.slug}`, 0.7, 'monthly', new Date(`${g.published}T12:00:00-03:00`))),
    page('/cadastro', 0.8, 'monthly'),
    page('/termos', 0.3, 'yearly'),
    page('/privacidade', 0.3, 'yearly'),
    page('/cookies', 0.3, 'yearly'),
  ];
}
