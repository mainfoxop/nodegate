import Link from 'next/link';
import {
  ArrowRight, BadgeDollarSign, Boxes, BookOpen, Check, ChevronRight, Clock, Download, Eye, FolderTree, History, KeyRound,
  LayoutGrid, LifeBuoy, Lock, Megaphone, MonitorPlay, RefreshCw, Router, ShieldCheck, ShoppingCart, Terminal, Users, WifiOff, Zap,
} from 'lucide-react';
import { Reveal, TiltShot } from '@/components/site';
import { PLANS } from '@/lib/plans';
import { GUIDES, SOLUTIONS, guideBySlug, solutionBySlug, type Guide, type IconName, type Solution } from '@/lib/marketing';

const SITE = 'https://nodegate.com.br';

const ICONS: Record<IconName, React.ElementType> = {
  Megaphone, LayoutGrid, FolderTree, Terminal, WifiOff, Eye, Boxes, Download, RefreshCw, ShoppingCart, Lock, KeyRound,
  LifeBuoy, Users, History, BadgeDollarSign, Zap, Router, MonitorPlay,
};

/** Ícone de cada solução nos cartões e menus. */
export const SOLUTION_ICON: Record<string, React.ElementType> = {
  'sinalizacao-digital': Megaphone,
  'tv-box': Boxes,
  'totens-e-pdv': ShoppingCart,
  'suporte-remoto': LifeBuoy,
  'alternativa-anydesk-teamviewer': RefreshCw,
};

function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}

function breadcrumb(items: [string, string][]) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}` })),
  };
}

function Crumbs({ items }: { items: [string, string][] }) {
  return (
    <nav aria-label="Você está em" className="flex flex-wrap items-center gap-1 text-xs text-fg-3">
      {items.map(([name, href], i) => (
        <span key={href} className="inline-flex items-center gap-1">
          {i > 0 && <ChevronRight className="h-3 w-3" />}
          {i < items.length - 1 ? <Link href={href} className="transition hover:text-fg">{name}</Link> : <span className="text-fg-2">{name}</span>}
        </span>
      ))}
    </nav>
  );
}

function Kicker({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand/12 px-3 py-1 text-xs font-semibold text-cyan-300">{children}</div>;
}

function FaqList({ faq }: { faq: [string, string][] }) {
  return (
    <>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {faq.map(([q, a], i) => (
          <Reveal key={q} delay={(i % 2) * 60}>
            <details className="group rounded-2xl border border-line bg-surface p-5 transition open:border-brand/40 open:bg-surface-2/60">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-fg-3 transition group-open:rotate-45 group-open:bg-brand/20 group-open:text-cyan-300">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-fg-2">{a}</p>
            </details>
          </Reveal>
        ))}
      </div>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      }} />
    </>
  );
}

export function GuideCard({ guide }: { guide: Guide }) {
  return (
    <Link href={`/guias/${guide.slug}`} className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-6 transition hover:-translate-y-1 hover:border-brand/40 hover:bg-surface-2">
      <div className="flex items-center gap-2 text-xs text-fg-3"><BookOpen className="h-3.5 w-3.5 text-cyan-300" />Guia · {guide.minutes} min de leitura</div>
      <h3 className="mt-3 font-display text-lg font-semibold leading-snug">{guide.h1}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-3">{guide.description}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-cyan-300">Ler o guia<ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
    </Link>
  );
}

export function SolutionCard({ solution }: { solution: Solution }) {
  const Icon = SOLUTION_ICON[solution.slug] ?? MonitorPlay;
  return (
    <Link href={`/solucoes/${solution.slug}`} className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-6 transition hover:-translate-y-1 hover:border-brand/40 hover:bg-surface-2">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-brand/25 to-cyan/10 text-cyan-300"><Icon className="h-6 w-6" /></div>
      <h3 className="font-display font-semibold">{solution.name}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-3">{solution.description}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-cyan-300">Conhecer<ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
    </Link>
  );
}

function FinalCta({ title, sub }: { title: string; sub: string }) {
  return (
    <section className="mx-auto max-w-6xl px-5 py-20 sm:px-6">
      <div className="relative overflow-hidden rounded-3xl border border-brand/30 bg-gradient-to-br from-brand-900/85 via-[#0a1f6b]/80 to-[#063a6b]/85 px-6 py-14 text-center sm:p-14">
        <ShieldCheck className="mx-auto h-10 w-10 text-cyan" />
        <h2 className="mx-auto mt-5 max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
        <p className="mx-auto mt-4 max-w-xl text-fg-2">{sub}</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/cadastro" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 font-semibold text-brand-900 transition hover:bg-cyan-300">Testar grátis por 5 dias<ArrowRight className="h-4 w-4" /></Link>
          <a href="mailto:contato@nodegate.com.br?subject=Quero%20conhecer%20o%20NodeGate" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/25 px-6 font-medium text-white transition hover:bg-white/10">Falar com vendas</a>
        </div>
      </div>
    </section>
  );
}

/** Página de solução por segmento (/solucoes/[slug]). */
export function SolutionPage({ s }: { s: Solution }) {
  const plan = PLANS.find((p) => p.id === s.plan.id)!;
  const guides = s.guides.map(guideBySlug).filter((g): g is Guide => !!g);
  const others = SOLUTIONS.filter((o) => o.slug !== s.slug);
  const crumbs: [string, string][] = [['Início', '/'], ['Soluções', '/solucoes'], [s.name, `/solucoes/${s.slug}`]];
  return (
    <>
      <JsonLd data={breadcrumb(crumbs)} />
      <section className="relative overflow-hidden">
        <div className="grid-bg absolute inset-0 opacity-25 [mask-image:radial-gradient(ellipse_at_top,black,transparent_65%)]" />
        <div className="absolute left-1/2 top-[-240px] h-[560px] w-[900px] -translate-x-1/2 rounded-full bg-brand/25 blur-[150px]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-14">
          <div>
            <Crumbs items={crumbs} />
            <div className="rise mt-6 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-cyan-300">
              <Zap className="h-3.5 w-3.5" />{s.kicker}
            </div>
            <h1 className="rise mt-5 font-display text-[2.3rem] font-bold leading-[1.06] tracking-tight sm:text-5xl" style={{ animationDelay: '60ms' }}>
              {s.h1} <span className="text-gradient">{s.highlight}</span>
            </h1>
            <p className="rise mt-6 max-w-xl text-lg leading-relaxed text-fg-2" style={{ animationDelay: '120ms' }}>{s.sub}</p>
            <div className="rise mt-8 flex flex-col gap-3 sm:flex-row" style={{ animationDelay: '180ms' }}>
              <Link href="/cadastro" className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-6 font-medium text-white shadow-[0_10px_40px_-10px_rgba(10,92,255,.9)] transition hover:brightness-110">
                Testar grátis por 5 dias<ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
              </Link>
              <Link href="/#video" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line-2 px-6 font-medium transition hover:bg-surface">
                <MonitorPlay className="h-4 w-4" />Ver em ação
              </Link>
            </div>
            <p className="rise mt-4 text-xs text-fg-3" style={{ animationDelay: '220ms' }}>Sem cartão de crédito · Configuração em 1 minuto · Cancele quando quiser</p>
          </div>
          <div className="rise" style={{ animationDelay: '160ms' }}>
            <TiltShot src={s.shot.src} alt={s.shot.alt} badge={s.shot.badge} />
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-bg-2/50">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <Kicker>O problema</Kicker>
              <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Isso soa familiar?</h2>
            </div>
          </Reveal>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {s.pains.map((p, i) => (
              <Reveal key={p.t} delay={i * 70}>
                <div className="h-full rounded-2xl border border-line bg-surface p-6">
                  <h3 className="font-display font-semibold">{p.t}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-fg-3">{p.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-24">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <Kicker>A solução</Kicker>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Como o NodeGate resolve</h2>
          </div>
        </Reveal>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {s.features.map((f, i) => {
            const Icon = ICONS[f.icon];
            return (
              <Reveal key={f.t} delay={(i % 3) * 70}>
                <div className="group h-full rounded-2xl border border-line bg-surface p-6 transition hover:-translate-y-1 hover:border-brand/40 hover:bg-surface-2">
                  <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-brand/25 to-cyan/10 text-cyan-300"><Icon className="h-5 w-5" /></div>
                  <h3 className="font-display font-semibold">{f.t}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-fg-3">{f.d}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      <section className="border-y border-line bg-bg-2/50">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-20 lg:grid-cols-[1fr_1.1fr]">
          <Reveal>
            <Kicker>Comece em minutos</Kicker>
            <h2 className="font-display text-3xl font-bold tracking-tight">Pronto em 3 passos</h2>
            <ol className="mt-6 space-y-4">
              {[
                ['Instale o app', 'Baixe o NodeGate no aparelho — Android 7+, Android TV ou Windows 10/11.'],
                ['Vincule com um código', 'Gere um código no painel e digite no aparelho. Ele aparece na sua conta na hora.'],
                ['Acesse quando quiser', 'Clique em "Acessar" e controle o aparelho em tempo real, de qualquer lugar.'],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-brand text-sm font-bold text-white">{i + 1}</span>
                  <div><div className="font-medium">{t}</div><div className="mt-1 text-sm text-fg-3">{d}</div></div>
                </li>
              ))}
            </ol>
            <Link href="/download" className="mt-7 inline-flex items-center gap-2 text-sm font-medium text-cyan-300 hover:text-cyan"><Download className="h-4 w-4" />Ver downloads</Link>
          </Reveal>
          <Reveal delay={120}>
            <div className="rounded-2xl border border-brand/40 bg-surface p-7 shadow-[0_20px_60px_-30px_rgba(10,92,255,.7)]">
              <div className="text-xs font-semibold uppercase tracking-wider text-fg-3">Plano sugerido</div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold">{plan.name}</span>
                <span className="text-fg-2">a partir de R$ {plan.annual}/mês no anual</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-fg-2">{s.plan.why}</p>
              <ul className="mt-5 grid gap-2 text-sm text-fg-2 sm:grid-cols-2">
                {[`${plan.seats} ${plan.seats > 1 ? 'técnicos' : 'técnico'}`, `${plan.connections} ${plan.connections > 1 ? 'acessos simultâneos' : 'acesso por vez'}`, `Até ${plan.devices} aparelhos no painel`, ...plan.features.slice(1, 2)].map((t) => (
                  <li key={t} className="flex items-center gap-2"><Check className="h-4 w-4 text-ok" />{t}</li>
                ))}
              </ul>
              <Link href="/#precos" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-cyan-300 hover:text-cyan">Comparar todos os planos<ArrowRight className="h-4 w-4" /></Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 py-24">
        <Reveal>
          <div className="mx-auto mb-12 max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Perguntas frequentes</h2>
          </div>
        </Reveal>
        <FaqList faq={s.faq} />
      </section>

      {guides.length > 0 && (
        <section className="border-t border-line bg-bg-2/50">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <h2 className="font-display text-2xl font-bold tracking-tight">Guias para aprofundar</h2>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {guides.map((g) => <GuideCard key={g.slug} guide={g} />)}
            </div>
          </div>
        </section>
      )}

      <FinalCta title="Pare de se deslocar para resolver problema de tela" sub="Teste o NodeGate grátis por 5 dias com todos os recursos. Sem cartão de crédito." />

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="text-xs font-semibold uppercase tracking-wider text-fg-3">Outras soluções</div>
        <div className="mt-3 flex flex-wrap gap-2">
          {others.map((o) => (
            <Link key={o.slug} href={`/solucoes/${o.slug}`} className="rounded-full border border-line bg-surface px-4 py-2 text-sm text-fg-2 transition hover:border-brand/40 hover:text-fg">{o.name}</Link>
          ))}
        </div>
      </section>
    </>
  );
}

/** Artigo informativo (/guias/[slug]). */
export function GuidePage({ g }: { g: Guide }) {
  const solution = solutionBySlug(g.solution);
  const related = GUIDES.filter((o) => o.slug !== g.slug).slice(0, 3);
  const crumbs: [string, string][] = [['Início', '/'], ['Guias', '/guias'], [g.h1, `/guias/${g.slug}`]];
  const date = new Date(`${g.published}T12:00:00-03:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <>
      <JsonLd data={breadcrumb(crumbs)} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'Article',
        headline: g.h1, description: g.description, inLanguage: 'pt-BR',
        datePublished: g.published, dateModified: g.published,
        mainEntityOfPage: `${SITE}/guias/${g.slug}`, image: `${SITE}/og.jpg`,
        author: { '@type': 'Organization', name: 'NodeGate', url: SITE },
        publisher: { '@id': `${SITE}/#org` },
      }} />
      <div className="relative">
        <div className="absolute left-1/2 top-0 h-[320px] w-[700px] -translate-x-1/2 rounded-full bg-brand/10 blur-[130px]" />
        <article className="relative mx-auto max-w-3xl px-6 py-14 sm:py-18">
          <Crumbs items={crumbs} />
          <h1 className="mt-6 font-display text-3xl font-bold leading-tight tracking-tight sm:text-[2.6rem]">{g.h1}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-3">
            <span>Equipe NodeGate</span>
            <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{g.minutes} min de leitura</span>
            <time dateTime={g.published}>{date}</time>
          </div>
          <p className="mt-8 text-lg leading-relaxed text-fg-2">{g.intro}</p>

          <nav className="mt-8 rounded-2xl border border-line bg-surface p-5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-3">Neste guia</div>
            <ol className="grid gap-1.5 text-sm sm:grid-cols-2">
              {g.sections.map((s, i) => (
                <li key={s.h}><a href={`#s${i + 1}`} className="text-fg-2 transition hover:text-brand-400">{s.h}</a></li>
              ))}
            </ol>
          </nav>

          <div className="mt-10 space-y-10">
            {g.sections.map((s, i) => (
              <section key={s.h} id={`s${i + 1}`} className="scroll-mt-24">
                <h2 className="font-display text-2xl font-semibold text-fg">{s.h}</h2>
                <div className="legal-body mt-3 space-y-4 text-[16px] leading-relaxed text-fg-2">
                  {s.p.map((t) => <p key={t}>{t}</p>)}
                  {s.list && <ul>{s.list.map((t) => <li key={t}>{t}</li>)}</ul>}
                </div>
              </section>
            ))}
          </div>

          {solution && (
            <div className="mt-14 rounded-2xl border border-brand/40 bg-gradient-to-br from-brand/15 to-cyan/5 p-7">
              <div className="text-xs font-semibold uppercase tracking-wider text-cyan-300">NodeGate para {solution.name.toLowerCase()}</div>
              <h2 className="mt-2 font-display text-2xl font-bold">{solution.h1} {solution.highlight}</h2>
              <p className="mt-3 text-fg-2">{solution.sub}</p>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Link href="/cadastro" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-5 font-medium text-white transition hover:brightness-110">Testar grátis por 5 dias<ArrowRight className="h-4 w-4" /></Link>
                <Link href={`/solucoes/${solution.slug}`} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line-2 px-5 font-medium transition hover:bg-surface">Conhecer a solução</Link>
              </div>
            </div>
          )}
        </article>
      </div>

      <section className="border-t border-line bg-bg-2/50">
        <div className="mx-auto max-w-6xl px-6 py-16">
          <h2 className="font-display text-2xl font-bold tracking-tight">Continue lendo</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {related.map((r) => <GuideCard key={r.slug} guide={r} />)}
          </div>
        </div>
      </section>
    </>
  );
}

/** Cabeçalho das páginas-índice (/solucoes e /guias). */
export function IndexHeader({ crumbs, title, sub }: { crumbs: [string, string][]; title: string; sub: string }) {
  return (
    <div className="relative">
      <JsonLd data={breadcrumb(crumbs)} />
      <div className="absolute left-1/2 top-0 h-[320px] w-[700px] -translate-x-1/2 rounded-full bg-brand/15 blur-[130px]" />
      <div className="relative mx-auto max-w-6xl px-6 pt-14">
        <Crumbs items={crumbs} />
        <h1 className="mt-6 max-w-3xl font-display text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-lg text-fg-2">{sub}</p>
      </div>
    </div>
  );
}
