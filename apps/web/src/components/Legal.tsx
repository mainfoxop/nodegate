import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

export type Section = { h: string; body: React.ReactNode };

export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro?: React.ReactNode; sections: Section[] }) {
  return (
    <div className="relative">
      <div className="absolute left-1/2 top-0 h-[320px] w-[700px] -translate-x-1/2 rounded-full bg-brand/10 blur-[130px]" />
      <article className="relative mx-auto max-w-3xl px-6 py-16 sm:py-20">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-fg-3 transition hover:text-fg"><ChevronLeft className="h-4 w-4" />Voltar ao site</Link>
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-fg-3">Última atualização: {updated}</p>
        {intro && <div className="mt-6 text-[15px] leading-relaxed text-fg-2">{intro}</div>}

        {/* Índice */}
        <nav className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-3">Nesta página</div>
          <ol className="grid gap-1.5 text-sm sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.h}><a href={`#s${i + 1}`} className="text-fg-2 transition hover:text-brand-400">{i + 1}. {s.h}</a></li>
            ))}
          </ol>
        </nav>

        <div className="mt-10 space-y-10">
          {sections.map((s, i) => (
            <section key={s.h} id={`s${i + 1}`} className="scroll-mt-24">
              <h2 className="font-display text-xl font-semibold text-fg">{i + 1}. {s.h}</h2>
              <div className="legal-body mt-3 space-y-3 text-[15px] leading-relaxed text-fg-2">{s.body}</div>
            </section>
          ))}
        </div>

        <div className="mt-14 rounded-2xl border border-line bg-bg-2/60 p-6 text-sm text-fg-3">
          Dúvidas sobre este documento? Fale com a gente em{' '}
          <a href="mailto:contato@nodegate.com.br" className="font-medium text-brand-400 hover:underline">contato@nodegate.com.br</a>.
        </div>
      </article>
    </div>
  );
}
