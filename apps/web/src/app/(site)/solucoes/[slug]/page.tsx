import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SolutionPage } from '@/components/Marketing';
import { SOLUTIONS, solutionBySlug } from '@/lib/marketing';

export const dynamicParams = false;

export function generateStaticParams() {
  return SOLUTIONS.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const s = solutionBySlug((await params).slug);
  if (!s) return {};
  const url = `/solucoes/${s.slug}`;
  return {
    title: s.title,
    description: s.description,
    alternates: { canonical: url },
    openGraph: { type: 'website', url, title: `${s.title} · NodeGate`, description: s.description, images: ['/og.jpg'] },
  };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const s = solutionBySlug((await params).slug);
  if (!s) notFound();
  return <SolutionPage s={s} />;
}
