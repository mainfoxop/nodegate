import Link from 'next/link';
import {
  ArrowRight, Boxes, Check, Clock, FolderTree, Gauge, History, KeyRound, LayoutGrid, LifeBuoy, Lock, Megaphone, Monitor, MonitorPlay,
  MousePointerClick, ShieldCheck, ShoppingCart, Smartphone, Sparkles, Terminal, Tv, Users, Zap,
} from 'lucide-react';
import { Reveal, Counter, TiltShot, VideoPlayer } from '@/components/site';
import { Pricing } from '@/components/Pricing';
import { MobileCta } from '@/components/MobileCta';

const FEATURES = [
  { icon: MonitorPlay, title: 'Acesso remoto em tempo real', desc: 'Vídeo H.264 acelerado por hardware, com qualidade que se ajusta à sua internet. Toque, arraste, digite e navegue como se estivesse na frente do aparelho.' },
  { icon: LayoutGrid, title: 'Mural de telas', desc: 'Veja dezenas de telas ao mesmo tempo e descubra na hora qual TV travou, apagou ou saiu do conteúdo.' },
  { icon: FolderTree, title: 'Organização por grupos', desc: 'Separe por loja, cliente ou região. Busque por nome, modelo, IP ou tag e aja em centenas de aparelhos de uma vez.' },
  { icon: Terminal, title: 'Manutenção completa', desc: 'Terminal, gerenciamento de apps, configurações e reinício remoto (Windows, ou Android com root). Resolva sem visita técnica.' },
  { icon: Users, title: 'Equipe com permissões', desc: 'Donos, administradores, técnicos e observadores. Limite cada pessoa aos grupos certos.' },
  { icon: History, title: 'Auditoria de tudo', desc: 'Cada sessão, comando e alteração fica registrada com quem, quando e de onde.' },
  { icon: KeyRound, title: 'Senha e consentimento', desc: 'Defina uma senha de acesso no aparelho, use código único ou aceite na tela. Você decide quem entra.' },
  { icon: Lock, title: 'Segurança de verdade', desc: 'Conexões criptografadas, tickets assinados que expiram em segundos, 2FA e aviso de sessão no aparelho.' },
];

const SHOWCASE = [
  {
    badge: 'app.nodegate.com.br/painel/aparelhos', src: '/shots/aparelhos.jpg', kicker: 'Painel',
    title: 'Toda a sua frota em um lugar', desc: 'Online, offline e o que precisa de atenção — separado por loja, cliente ou região. Miniaturas reais de cada tela, atualizadas sozinhas.',
    points: ['Busca por nome, modelo, IP ou tag', 'Grupos e ações em massa', 'Status e telemetria ao vivo'],
  },
  {
    badge: 'app.nodegate.com.br/painel/mural', src: '/shots/mural.jpg', kicker: 'Mural de telas',
    title: 'Veja tudo ao mesmo tempo', desc: 'Dezenas de telas lado a lado, atualizando a cada poucos segundos. Bateu o olho, descobriu qual travou, apagou ou saiu do conteúdo.',
    points: ['Grade de 2 a 6 colunas', 'Atualização automática', 'Tela cheia para a parede de monitores'],
  },
  {
    badge: 'app.nodegate.com.br/painel/remoto', src: '/shots/remoto.jpg', kicker: 'Controle remoto',
    title: 'Controle como se estivesse lá', desc: 'Mouse, teclado, atalhos, Ctrl+Alt+Del, envio de texto e troca de monitor. Cursor instantâneo e vídeo fluido, de qualquer lugar.',
    points: ['Mouse e teclado completos', 'Atalhos do sistema', 'Gravação e captura de tela'],
  },
];

const USE_CASES = [
  { icon: Megaphone, href: '/solucoes/sinalizacao-digital', title: 'Sinalização digital', desc: 'Painéis e TVs de propaganda em lojas, academias e condomínios. Veja o que está no ar e corrija conteúdo parado à distância.' },
  { icon: ShoppingCart, href: '/solucoes/totens-e-pdv', title: 'Totens e PDV', desc: 'Caixas, autoatendimento e cardápios digitais. Reinicie, atualize o app e destrave a operação sem ir até o local.' },
  { icon: LifeBuoy, href: '/solucoes/suporte-remoto', title: 'Suporte remoto', desc: 'Ajude clientes e colaboradores na hora: acesso não assistido com senha, código único ou confirmação na tela.' },
  { icon: Boxes, href: '/solucoes/tv-box', title: 'Frotas de TV Box', desc: 'Dezenas ou centenas de aparelhos em várias cidades, organizados por grupo, com atualização e manutenção em massa.' },
];

const SECURITY = [
  { icon: Lock, t: 'Conexões criptografadas de ponta a ponta' },
  { icon: Clock, t: 'Tickets de acesso assinados que expiram em segundos' },
  { icon: KeyRound, t: 'Senha de acesso, código único ou confirmação na tela' },
  { icon: ShieldCheck, t: 'Autenticação em dois fatores (2FA)' },
  { icon: Monitor, t: 'Aviso de sessão na tela do próprio aparelho' },
  { icon: Users, t: 'Permissões por equipe e níveis de acesso' },
  { icon: History, t: 'Auditoria completa de todas as ações' },
];

const CHAPTERS = [
  { label: 'Instale, vincule e acesse', at: 9 },
  { label: 'Toda a frota num painel', at: 18 },
  { label: 'Mural de telas ao vivo', at: 23.5 },
  { label: 'Controle em tempo real', at: 28.5 },
  { label: 'Segurança e auditoria', at: 35 },
];

const FAQ = [
  ['O que é um "acesso simultâneo"?', 'É quantos aparelhos a sua equipe consegue acessar ao mesmo tempo. No plano Solo é 1 por vez: você pode ter até 10 telas cadastradas e alternar entre elas sempre que quiser.'],
  ['O aparelho atendido precisa pagar licença?', 'Não. Você paga por técnico e por acessos simultâneos. O aparelho do cliente só instala o app NodeGate, que é gratuito.'],
  ['Funciona em TV Box sem root?', 'Sim. O app usa a captura de tela e a acessibilidade do Android, que funcionam na grande maioria dos aparelhos a partir do Android 7. Com root, o controle fica ainda mais completo.'],
  ['Preciso abrir portas ou configurar o roteador?', 'Não. O aparelho se conecta para fora, pela internet comum. Funciona em Wi-Fi, cabo ou 4G, atrás de qualquer roteador.'],
  ['Alguém precisa aceitar na tela?', 'Você escolhe: acesso não assistido com senha, código único que o cliente informa, ou confirmação na tela do aparelho a cada acesso.'],
  ['Quanto de internet consome?', 'Na qualidade automática, entre 0,5 e 2,5 Mbps enquanto a sessão está aberta. Fora das sessões, praticamente nada.'],
  ['Posso trocar de plano ou cancelar?', 'Sim, a qualquer momento pelo painel. A troca para um plano maior vale na hora; ao cancelar, você continua com acesso até o fim do período já pago.'],
  ['Como funciona o teste grátis?', 'São 5 dias com todos os recursos, sem cartão de crédito. Ao final, escolha um plano para continuar usando.'],
];

const FAQ_JSONLD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
};

function BrowserBar({ url }: { url: string }) {
  return (
    <div className="flex items-center gap-1.5 border-b border-line bg-bg-2 px-3 py-2.5">
      <span className="h-2.5 w-2.5 rounded-full bg-err/70" /><span className="h-2.5 w-2.5 rounded-full bg-warn/70" /><span className="h-2.5 w-2.5 rounded-full bg-ok/70" />
      <span className="ml-2 truncate rounded-md bg-surface px-2.5 py-0.5 font-mono text-[10px] text-fg-3">{url}</span>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="grid-bg absolute inset-0 opacity-25 [mask-image:radial-gradient(ellipse_at_top,black,transparent_65%)]" />
      <div className="absolute left-1/2 top-[-240px] h-[640px] w-[980px] -translate-x-1/2 rounded-full bg-brand/25 blur-[150px]" />
      <div className="absolute right-[-140px] top-[180px] h-[380px] w-[380px] rounded-full bg-cyan/10 blur-[120px]" />

      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.02fr_1fr] lg:gap-10 lg:pt-24">
        {/* Texto — visível já no carregamento (animação CSS, não depende de rolagem) */}
        <div className="text-center lg:text-left">
          <div className="rise mb-6 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-cyan-300">
            <Zap className="h-3.5 w-3.5" />Acesso remoto · Android TV · Android · Windows
          </div>
          <h1 className="rise font-display text-[2.6rem] font-bold leading-[1.04] tracking-tight sm:text-6xl" style={{ animationDelay: '60ms' }}>
            Acesso remoto para <span className="text-gradient">todas as suas telas</span>, de qualquer lugar
          </h1>
          <p className="rise mx-auto mt-6 max-w-xl text-lg leading-relaxed text-fg-2 lg:mx-0" style={{ animationDelay: '120ms' }}>
            Veja a tela ao vivo, controle com mouse e teclado e faça manutenção em TVs, TV Boxes, celulares e PCs — sem abrir portas e sem visita técnica.
          </p>
          <div className="rise mt-9 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start" style={{ animationDelay: '180ms' }}>
            <Link href="/cadastro" className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-6 font-medium text-white shadow-[0_10px_40px_-10px_rgba(10,92,255,.9)] transition hover:brightness-110">
              Testar grátis por 5 dias<ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </Link>
            <a href="#video" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line-2 px-6 font-medium transition hover:bg-surface">
              <MonitorPlay className="h-4 w-4" />Ver em ação
            </a>
          </div>
          <p className="rise mt-4 text-xs text-fg-3" style={{ animationDelay: '220ms' }}>Sem cartão de crédito · Configuração em 1 minuto · Cancele quando quiser</p>
          <div className="rise mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-fg-2 lg:justify-start" style={{ animationDelay: '260ms' }}>
            {[[Tv, 'Android TV'], [Smartphone, 'Android'], [Monitor, 'Windows']].map(([I, n]) => {
              const Icon = I as React.ElementType;
              return <span key={n as string} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface/60 px-3 py-1.5"><Icon className="h-4 w-4 text-cyan-300" />{n as string}</span>;
            })}
          </div>
        </div>

        {/* Produto real: painel + sessão remota, com cartões de status */}
        <div className="rise relative mx-auto w-full max-w-xl lg:max-w-none" style={{ animationDelay: '160ms' }}>
          <div className="absolute -inset-6 rounded-[40px] bg-gradient-to-br from-brand/30 via-cyan/10 to-transparent blur-3xl" />
          <div className="relative overflow-hidden rounded-2xl border border-line-2 bg-surface shadow-[0_40px_120px_-40px_rgba(10,92,255,.6)]">
            <BrowserBar url="app.nodegate.com.br/painel/aparelhos" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/shots/aparelhos.jpg" alt="Painel NodeGate com a lista de aparelhos e miniaturas ao vivo" width={1568} height={744} className="block w-full" fetchPriority="high" />
          </div>
          <div className="floaty absolute -bottom-10 -right-2 w-[58%] overflow-hidden rounded-xl border border-line-2 bg-surface shadow-2xl sm:-right-6">
            <BrowserBar url="sessão remota · Dom Duke" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/shots/remoto.jpg" alt="Sessão de acesso remoto controlando um computador" width={1568} height={744} className="block w-full" />
          </div>
          <div className="floaty absolute -left-3 top-8 hidden items-center gap-2 rounded-xl border border-line-2 bg-bg-2/90 px-3 py-2 text-xs font-medium shadow-xl backdrop-blur sm:flex" style={{ animationDelay: '1.2s' }}>
            <span className="h-2 w-2 rounded-full bg-ok dot-online" />Acesso remoto ativo
          </div>
          <div className="floaty absolute -left-5 bottom-6 hidden items-center gap-2 rounded-xl border border-line-2 bg-bg-2/90 px-3 py-2 text-xs font-medium shadow-xl backdrop-blur sm:flex" style={{ animationDelay: '2.4s' }}>
            <Lock className="h-3.5 w-3.5 text-cyan-300" />Conexão criptografada
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <MobileCta />

      <section className="border-y border-line bg-bg-2/60">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-6 py-12 text-center md:grid-cols-4">
          {[
            { v: <Counter text="H.264" />, l: 'vídeo acelerado por hardware' },
            { v: <Counter to={0} suffix="" text="0 portas" />, l: 'para abrir no roteador' },
            { v: <Counter to={3} />, l: 'plataformas num app só' },
            { v: <Counter to={100} suffix="%" />, l: 'das ações auditadas' },
          ].map((s, i) => (
            <Reveal key={i} delay={i * 80}>
              <div className="font-display text-4xl font-bold text-gradient">{s.v}</div>
              <div className="mt-1 text-sm text-fg-3">{s.l}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Vídeo explicativo + tutoriais por capítulo */}
      <section id="video" className="mx-auto max-w-6xl px-6 py-24">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan/25 bg-cyan/5 px-3 py-1 text-xs font-medium text-cyan-300"><Sparkles className="h-3.5 w-3.5" />Tour de 45 segundos</div>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Veja o NodeGate em ação</h2>
            <p className="mt-4 text-fg-2">Do problema à solução em menos de um minuto. Pule direto para o capítulo que te interessa.</p>
          </div>
        </Reveal>
        <Reveal delay={120}>
          <div className="mt-12">
            <VideoPlayer src="/video/explainer.mp4" poster="/video/explainer-poster.jpg" chapters={CHAPTERS} />
          </div>
        </Reveal>
      </section>

      <section id="recursos" className="mx-auto max-w-6xl px-6 py-24">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Tudo para cuidar da sua frota</h2>
            <p className="mt-4 text-fg-2">Do acesso pontual à gestão de centenas de telas em várias cidades.</p>
          </div>
        </Reveal>
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 4) * 70}>
              <div className="group h-full rounded-2xl border border-line bg-surface p-6 transition hover:-translate-y-1 hover:border-brand/40 hover:bg-surface-2 hover:shadow-[0_20px_60px_-30px_rgba(10,92,255,.7)]">
                <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-brand/25 to-cyan/10 text-cyan-300 transition group-hover:scale-105"><f.icon className="h-5 w-5" /></div>
                <h3 className="font-display font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg-3">{f.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Showcase com screenshots reais */}
      <section className="border-y border-line bg-bg-2/50">
        <div className="mx-auto max-w-6xl space-y-28 px-6 py-28">
          {SHOWCASE.map((s, i) => (
            <div key={s.title} className={`grid items-center gap-12 lg:grid-cols-2 ${i % 2 ? 'lg:[&>*:first-child]:order-2' : ''}`}>
              <Reveal y={30}>
                <div className="inline-flex items-center gap-2 rounded-full bg-brand/12 px-3 py-1 text-xs font-semibold text-cyan-300">{s.kicker}</div>
                <h3 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">{s.title}</h3>
                <p className="mt-4 text-lg text-fg-2">{s.desc}</p>
                <ul className="mt-6 space-y-3">
                  {s.points.map((p) => (
                    <li key={p} className="flex items-center gap-3 text-fg-2"><span className="grid h-6 w-6 place-items-center rounded-full bg-ok/15 text-ok"><Check className="h-3.5 w-3.5" /></span>{p}</li>
                  ))}
                </ul>
              </Reveal>
              <Reveal delay={120} y={30}>
                <TiltShot src={s.src} alt={s.title} badge={s.badge} />
              </Reveal>
            </div>
          ))}
        </div>
      </section>

      <section id="casos" className="mx-auto max-w-6xl px-6 py-24">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand/12 px-3 py-1 text-xs font-semibold text-cyan-300">Feito para operação em escala</div>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Acesso remoto para cada tipo de tela</h2>
            <p className="mt-4 text-fg-2">Uma loja ou uma frota em várias cidades — o NodeGate acompanha.</p>
          </div>
        </Reveal>
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {USE_CASES.map((u, i) => (
            <Reveal key={u.title} delay={(i % 4) * 70}>
              <Link href={u.href} className="group flex h-full flex-col rounded-2xl border border-line bg-surface p-6 transition hover:-translate-y-1 hover:border-brand/40">
                <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-brand/25 to-cyan/10 text-cyan-300"><u.icon className="h-6 w-6" /></div>
                <h3 className="font-display font-semibold">{u.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-fg-3">{u.desc}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-cyan-300">Saiba mais<ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="como-funciona" className="border-y border-line bg-bg-2/50">
        <div className="mx-auto max-w-6xl px-6 py-24">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand/12 px-3 py-1 text-xs font-semibold text-cyan-300">Comece em minutos</div>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Pronto em 3 passos</h2>
            <p className="mt-4 text-fg-2">Sem instalação complicada, sem configurar roteador.</p>
          </div>
        </Reveal>
        <div className="relative mt-14 grid gap-6 md:grid-cols-3">
          {/* Linha que liga as etapas (desktop) */}
          <div className="pointer-events-none absolute left-[16%] right-[16%] top-[88px] hidden h-px bg-gradient-to-r from-brand/0 via-brand/50 to-brand/0 md:block" />
          {[
            {
              t: 'Instale o app', d: 'Baixe o NodeGate na TV, no celular ou no PC. Um único app para TV e celular.',
              visual: (
                <div className="flex items-center justify-center gap-2.5">
                  {[Tv, Smartphone, Monitor].map((I, k) => (
                    <span key={k} className="grid h-12 w-12 place-items-center rounded-xl border border-line-2 bg-bg-2 text-cyan-300"><I className="h-5 w-5" /></span>
                  ))}
                </div>
              ),
            },
            {
              t: 'Vincule com um código', d: 'Gere um código no painel e digite no aparelho. Ele aparece na sua conta na hora.',
              visual: (
                <div className="mx-auto w-fit rounded-xl border border-line-2 bg-bg-2 px-5 py-2.5 text-center">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-fg-3">Código</div>
                  <div className="font-mono text-2xl font-bold tracking-[0.25em] text-cyan-300">872-175</div>
                </div>
              ),
            },
            {
              t: 'Acesse quando quiser', d: 'Clique em "Acessar" e controle o aparelho em tempo real, de qualquer lugar.',
              visual: (
                <div className="relative mx-auto h-14 w-24 rounded-lg border border-line-2 bg-gradient-to-br from-brand/30 to-cyan/10">
                  <span className="absolute left-2 top-2 h-1.5 w-1.5 rounded-full bg-ok dot-online" />
                  <MousePointerClick className="floaty absolute bottom-1.5 right-2 h-5 w-5 text-white" />
                </div>
              ),
            },
          ].map((s, i) => (
            <Reveal key={s.t} delay={i * 90}>
              <div className="relative h-full rounded-2xl border border-line bg-surface p-7 text-center transition hover:-translate-y-1 hover:border-brand/40">
                <span className="mx-auto mb-5 grid h-9 w-9 place-items-center rounded-full bg-gradient-brand font-display text-sm font-bold text-white shadow-[0_8px_24px_-8px_rgba(10,92,255,.9)]">{i + 1}</span>
                <div className="flex h-16 items-center justify-center">{s.visual}</div>
                <h3 className="mt-6 font-display text-lg font-semibold">{s.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-fg-3">{s.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
        </div>
      </section>

      <section id="seguranca" className="mx-auto max-w-6xl px-6 py-24">
        <div className="grid items-center gap-14 lg:grid-cols-2">
          <Reveal y={30}>
            <div className="relative mx-auto grid h-64 w-64 place-items-center">
              <div className="absolute inset-0 rounded-full bg-brand/20 blur-3xl" />
              <div className="absolute inset-6 rounded-full border border-brand/20" />
              <div className="absolute inset-12 rounded-full border border-cyan/20" />
              <div className="floaty grid h-32 w-32 place-items-center rounded-3xl bg-gradient-to-br from-brand to-cyan shadow-[0_30px_80px_-20px_rgba(10,92,255,.9)]">
                <ShieldCheck className="h-16 w-16 text-white" />
              </div>
            </div>
          </Reveal>
          <Reveal delay={120} y={30}>
            <div className="inline-flex items-center gap-2 rounded-full bg-brand/12 px-3 py-1 text-xs font-semibold text-cyan-300">Segurança</div>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">Seguro desde o primeiro acesso</h2>
            <p className="mt-4 text-lg text-fg-2">Você controla quem entra, como entra e tudo o que acontece. Nada roda fora das sessões que você abre.</p>
            <ul className="mt-7 space-y-3.5">
              {SECURITY.map((s) => (
                <li key={s.t} className="flex items-start gap-3">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface-2 text-cyan-300"><s.icon className="h-4 w-4" /></span>
                  <span className="text-fg-2">{s.t}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section id="precos" className="border-y border-line bg-bg-2/50">
        <div className="mx-auto max-w-6xl px-6 py-24">
        <Reveal>
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Um preço justo por técnico</h2>
            <p className="mt-4 text-fg-2">Você paga por técnico e por acessos simultâneos — <strong className="text-fg">o aparelho atendido nunca precisa de licença</strong>. Sessões ilimitadas dentro do seu plano. 5 dias grátis.</p>
          </div>
        </Reveal>
        <Reveal delay={120}>
          <div className="mt-12"><Pricing /></div>
        </Reveal>
        </div>
      </section>

      <section id="faq" className="border-t border-line bg-bg-2/60">
        <div className="mx-auto max-w-5xl px-6 py-24">
          <Reveal>
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Perguntas frequentes</h2>
              <p className="mt-4 text-fg-2">Não achou o que procurava? <a href="mailto:contato@nodegate.com.br" className="font-medium text-brand-400 hover:underline">Fale com a gente</a>.</p>
            </div>
          </Reveal>
          <div className="mt-12 grid items-start gap-3 lg:grid-cols-2">
            {FAQ.map(([q, a], i) => (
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
        </div>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSONLD) }} />
      </section>

      {/* CTA final com o loop da marca ao fundo */}
      <section className="mx-auto max-w-6xl px-5 py-24 sm:px-6">
        <div className="relative overflow-hidden rounded-3xl border border-brand/30 px-6 py-14 text-center sm:p-14">
          <video src="/video/hero.mp4" autoPlay muted loop playsInline preload="none" aria-hidden className="absolute inset-0 h-full w-full object-cover opacity-30" />
          <div className="absolute inset-0 bg-gradient-to-br from-brand-900/85 via-[#0a1f6b]/80 to-[#063a6b]/85" />
          <div className="relative">
            <ShieldCheck className="mx-auto h-10 w-10 text-cyan" />
            <h2 className="mx-auto mt-5 max-w-2xl font-display text-3xl font-bold tracking-tight sm:text-4xl">Pare de se deslocar para resolver problema de tela</h2>
            <p className="mx-auto mt-4 max-w-xl text-fg-2">Teste o NodeGate grátis por 5 dias com todos os recursos. Sem cartão de crédito.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/cadastro" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white px-6 font-semibold text-brand-900 transition hover:bg-cyan-300">Criar conta grátis<ArrowRight className="h-4 w-4" /></Link>
              <a href="mailto:contato@nodegate.com.br?subject=Quero%20conhecer%20o%20NodeGate" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/25 px-6 font-medium text-white transition hover:bg-white/10">Falar com vendas</a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
