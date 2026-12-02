import type { Metadata } from 'next';
import { GuideCard, IndexHeader } from '@/components/Marketing';
import { Reveal } from '@/components/site';
import { GUIDES } from '@/lib/marketing';

export const metadata: Metadata = {
  title: 'Guias de acesso remoto, TV Box e sinalização digital',
  description: 'Guias práticos sobre sinalização digital, mídia indoor, gestão de TV Box, acesso remoto em Android sem root e como escolher um software de acesso remoto.',
  alternates: { canonical: '/guias' },
};

export default function GuiasPage() {
  return (
    <>
      <IndexHeader
        crumbs={[['Início', '/'], ['Guias', '/guias']]}
        title="Guias e conteúdos"
        sub="Tudo o que você precisa saber para manter telas, TV Boxes e computadores funcionando à distância."
      />
      <section className="mx-auto max-w-6xl px-6 pb-24 pt-12">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {GUIDES.map((g, i) => (
            <Reveal key={g.slug} delay={(i % 3) * 70}><GuideCard guide={g} /></Reveal>
          ))}
        </div>
      </section>
    </>
  );
}
