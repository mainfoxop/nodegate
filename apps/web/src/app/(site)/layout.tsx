import Link from 'next/link';
import { Logo } from '@/components/Logo';
import { Github } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { GITHUB_URL, githubStars } from '@/lib/github';

const FOOTER = [
  {
    title: 'Produto',
    links: [
      ['Recursos', '/#recursos'],
      ['Ver em ação', '/#video'],
      ['Como funciona', '/#como-funciona'],
      ['Preços', '/#precos'],
      ['Download', '/download'],
      ['Código aberto (GitHub)', GITHUB_URL],
      ['Guias', '/guias'],
    ],
  },
  {
    title: 'Casos de uso',
    links: [
      ['Sinalização digital', '/solucoes/sinalizacao-digital'],
      ['Frotas de TV Box', '/solucoes/tv-box'],
      ['Totens e PDV', '/solucoes/totens-e-pdv'],
      ['Técnicos e TI', '/solucoes/suporte-remoto'],
      ['Alternativa ao AnyDesk', '/solucoes/alternativa-anydesk-teamviewer'],
    ],
  },
  {
    title: 'Conta',
    links: [
      ['Entrar', '/login'],
      ['Criar conta grátis', '/cadastro'],
      ['Acessar o painel', '/painel'],
    ],
  },
  {
    title: 'Legal',
    links: [
      ['Termos de uso', '/termos'],
      ['Política de privacidade', '/privacidade'],
      ['Política de cookies', '/cookies'],
      ['Contato', 'mailto:contato@nodegate.com.br'],
    ],
  },
];

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const stars = await githubStars();
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden">
      <SiteHeader stars={stars} />
      <main className="flex-1">{children}</main>

      <footer className="border-t border-line bg-bg-2/60">
        <div className="mx-auto max-w-6xl px-6 py-14">
          <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(4,1fr)]">
            <div className="max-w-xs">
              <Logo className="text-lg" />
              <p className="mt-4 text-sm leading-relaxed text-fg-3">
                Acesso remoto e gestão de TVs, TV Boxes, celulares e computadores — em tempo real, de qualquer lugar, sem visita técnica.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-fg-3">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-ok/25 bg-ok/10 px-2.5 py-1 text-ok">
                  <span className="h-1.5 w-1.5 rounded-full bg-ok dot-online" />Sistemas operacionais
                </span>
                <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-line-2 px-2.5 py-1 text-fg-2 transition hover:border-brand/40 hover:text-fg">
                  <Github className="h-3.5 w-3.5" />Código aberto no GitHub
                </a>
              </div>
            </div>
            {FOOTER.map((col) => (
              <div key={col.title}>
                <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-fg-3">{col.title}</div>
                <ul className="space-y-2.5 text-sm">
                  {col.links.map(([label, href]) => (
                    <li key={label}>
                      {href.startsWith('/') ? (
                        <Link href={href} className="text-fg-2 transition hover:text-fg">{label}</Link>
                      ) : (
                        <a href={href} {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="text-fg-2 transition hover:text-fg">{label}</a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-line pt-6 text-xs text-fg-3 sm:flex-row sm:items-center">
            <span>© {new Date().getFullYear()} NodeGate. Todos os direitos reservados.</span>
            <span>Feito no Brasil · Suporte em português</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
