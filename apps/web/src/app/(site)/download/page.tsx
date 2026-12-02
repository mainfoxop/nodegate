import Link from 'next/link';
import { Download, Monitor, MonitorPlay, Smartphone, Tv } from 'lucide-react';
import { Reveal } from '@/components/site';
import { InstallPanelCard } from '@/components/InstallApp';

export const metadata = { title: 'Download' };

const ITEMS: { icon: typeof Tv; title: string; badge?: string; desc: string; href: string; cta: string; soon?: boolean }[] = [
  { icon: Tv, title: 'Android TV / TV Box', desc: 'Android 7 ou superior. Na TV, abra o navegador ou o app Downloader e digite nodegate.com.br/apk', href: '/downloads/NodeGate.apk', cta: 'Baixar APK' },
  { icon: Smartphone, title: 'Celular e tablet Android', desc: 'O mesmo app da TV. Permita a instalação de “fontes desconhecidas” quando o Android pedir.', href: '/downloads/NodeGate.apk', cta: 'Baixar APK' },
  { icon: Monitor, title: 'Windows 10 e 11', desc: 'Instala como serviço: funciona na tela de login e reinicia junto com o computador.', href: '/downloads/NodeGate-Setup.exe', cta: 'Baixar instalador' },
];

const STEPS = [
  ['1', 'Baixe e instale', 'Escolha o seu aparelho acima e instale o NodeGate.'],
  ['2', 'Gere um código', 'No painel, abra Aparelhos → Adicionar aparelho.'],
  ['3', 'Vincule e pronto', 'Digite o código no aparelho. Ele aparece na sua conta na hora.'],
];

export default function DownloadPage() {
  return (
    <section className="relative mx-auto max-w-5xl px-6 py-20">
      <div className="absolute left-1/2 top-0 h-[360px] w-[700px] -translate-x-1/2 rounded-full bg-brand/15 blur-[130px]" />
      <Reveal>
        <div className="relative text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.png" alt="NodeGate" className="mx-auto mb-5 h-20 w-20 rounded-2xl shadow-[0_20px_60px_-20px_rgba(10,92,255,.8)]" />
          <h1 className="font-display text-4xl font-bold tracking-tight">Baixe o NodeGate</h1>
          <p className="mt-3 text-fg-2">Instale no aparelho e vincule com o código gerado no painel.</p>
        </div>
      </Reveal>

      <div className="mt-12 grid gap-5 md:grid-cols-3">
        {ITEMS.map((i, k) => (
          <Reveal key={i.title} delay={k * 90}>
            <div className="flex h-full flex-col rounded-2xl border border-line bg-surface p-6 transition hover:-translate-y-1 hover:border-brand/40">
              <div className="flex items-center justify-between">
                <div className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-brand/25 to-cyan/10 text-cyan-300"><i.icon className="h-6 w-6" /></div>
                {i.badge && <span className="rounded-full border border-brand/30 bg-brand/10 px-2.5 py-1 text-xs font-semibold text-cyan-300">{i.badge}</span>}
              </div>
              <h2 className="mt-4 font-display text-lg font-semibold">{i.title}</h2>
              <p className="mt-2 flex-1 text-sm text-fg-3">{i.desc}</p>
              {i.soon ? <span className="mt-6 rounded-xl border border-line-2 py-2.5 text-center text-sm text-fg-3">Em breve</span>
                : <a href={i.href} className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-gradient-brand py-2.5 text-sm font-medium text-white transition hover:brightness-110"><Download className="h-4 w-4" />{i.cta}</a>}
            </div>
          </Reveal>
        ))}
      </div>

      <Reveal delay={100}>
        <div className="relative mt-10 overflow-hidden rounded-2xl border border-brand/30 bg-gradient-to-br from-brand/15 via-surface to-cyan/10 p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-cyan/20 blur-3xl" />
          <div className="relative flex flex-col gap-6 md:flex-row md:items-center">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand/30 to-cyan/10 text-cyan-300"><Smartphone className="h-7 w-7" /></div>
            <div className="flex-1">
              <h2 className="font-display text-xl font-semibold">Acesse e gerencie pelo celular</h2>
              <p className="mt-1.5 text-sm text-fg-2">
                Instale o app do painel no Android ou iPhone: ele abre em tela cheia pelo ícone e acessa a tela de qualquer aparelho,
                com toque, zoom e o teclado do celular. Não precisa de loja de aplicativos.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 md:w-60">
              <InstallPanelCard />
              <Link href="/painel" className="text-center text-xs text-fg-3 hover:text-fg">ou abra o painel no navegador</Link>
            </div>
          </div>
        </div>
      </Reveal>

      <Reveal delay={120}>
        <div className="mt-16 rounded-2xl border border-line bg-bg-2/60 p-8">
          <h2 className="font-display text-xl font-semibold">Como instalar</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {STEPS.map(([n, t, d]) => (
              <div key={n} className="flex gap-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-brand text-sm font-bold text-white">{n}</span>
                <div><div className="font-medium">{t}</div><div className="mt-1 text-sm text-fg-3">{d}</div></div>
              </div>
            ))}
          </div>
          <Link href="/#video" className="mt-7 inline-flex items-center gap-2 text-sm font-medium text-cyan-300 hover:text-cyan"><MonitorPlay className="h-4 w-4" />Ver o tour em vídeo</Link>
        </div>
      </Reveal>
    </section>
  );
}
