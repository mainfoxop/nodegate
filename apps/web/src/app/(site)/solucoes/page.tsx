import type { Metadata } from 'next';
import { IndexHeader, SolutionCard } from '@/components/Marketing';
import { Reveal } from '@/components/site';
import { SOLUTIONS } from '@/lib/marketing';

export const metadata: Metadata = {
  title: 'Soluções de acesso remoto por segmento',
  description: 'Acesso remoto e gestão de aparelhos para sinalização digital e mídia indoor, frotas de TV Box, totens e PDV, técnicos e equipes de TI.',
  alternates: { canonical: '/solucoes' },
};

export default function SolucoesPage() {
  return (
    <>
      <IndexHeader
        crumbs={[['Início', '/'], ['Soluções', '/solucoes']]}
        title="Acesso remoto para cada tipo de operação"
        sub="Da mídia indoor com centenas de telas ao técnico que atende um cliente por vez: veja como o NodeGate se encaixa no seu dia a dia."
      />
      <section className="mx-auto max-w-6xl px-6 pb-24 pt-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SOLUTIONS.map((s, i) => (
            <Reveal key={s.slug} delay={(i % 3) * 70}><SolutionCard solution={s} /></Reveal>
          ))}
        </div>
      </section>
    </>
  );
}
