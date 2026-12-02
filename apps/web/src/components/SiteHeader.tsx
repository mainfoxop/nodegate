'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Menu, X, ArrowRight, Github, Star } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { cn } from '@/components/ui';
import { GITHUB_URL, STARS_MIN_TO_SHOW, formatStars } from '@/lib/github';

const LINKS = [
  { href: '/#recursos', label: 'Recursos' },
  { href: '/solucoes', label: 'Soluções' },
  { href: '/#seguranca', label: 'Segurança' },
  { href: '/#precos', label: 'Preços' },
  { href: '/guias', label: 'Guias' },
  { href: '/download', label: 'Download' },
];

export function SiteHeader({ stars = null }: { stars?: number | null }) {
  const showStars = stars !== null && stars >= STARS_MIN_TO_SHOW;
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Trava o scroll do corpo com o menu mobile aberto.
  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  return (
    <header className={cn('sticky top-0 z-50 border-b transition-colors duration-300', scrolled || open ? 'glass border-line/70' : 'border-transparent bg-transparent')}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" onClick={() => setOpen(false)} className="shrink-0"><Logo className="text-lg sm:text-xl" /></Link>

        <nav className="hidden items-center gap-7 text-sm text-fg-2 md:flex">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="relative transition hover:text-fg after:absolute after:-bottom-1.5 after:left-0 after:h-0.5 after:w-0 after:rounded-full after:bg-gradient-brand after:transition-all hover:after:w-full">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <a
            href={GITHUB_URL} target="_blank" rel="noopener noreferrer"
            title="O NodeGate tem código aberto: veja no GitHub"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line-2 px-3 text-sm font-medium text-fg-2 transition hover:border-brand/40 hover:text-fg"
          >
            <Github className="h-4 w-4" />GitHub
            {showStars && <span className="ml-0.5 inline-flex items-center gap-1 border-l border-line-2 pl-2 text-xs text-fg-3"><Star className="h-3 w-3" />{formatStars(stars!)}</span>}
          </a>
          <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-medium text-fg-2 transition hover:text-fg">Entrar</Link>
          <Link href="/cadastro" className="group inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-4 py-2 text-sm font-medium text-white shadow-[0_8px_24px_-10px_rgba(10,92,255,.9)] transition hover:brightness-110">
            Teste grátis<ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
          </Link>
        </div>

        <button
          onClick={() => setOpen((v) => !v)}
          className="grid h-10 w-10 place-items-center rounded-xl text-fg-2 transition hover:bg-surface-2 hover:text-fg md:hidden"
          aria-label={open ? 'Fechar menu' : 'Abrir menu'} aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Menu mobile */}
      <div
        className={cn('grid overflow-hidden border-t border-line/70 bg-bg-2/95 backdrop-blur-xl transition-all duration-300 md:hidden',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}
      >
        <div className="min-h-0">
          <nav className="flex flex-col gap-1 px-4 py-4">
            {LINKS.map((l, i) => (
              <a
                key={l.href} href={l.href} onClick={() => setOpen(false)}
                className="rounded-xl px-4 py-3 text-[15px] font-medium text-fg-2 transition hover:bg-surface-2 hover:text-fg"
                style={{ transitionDelay: open ? `${i * 30}ms` : '0ms' }}
              >
                {l.label}
              </a>
            ))}
            <a
              href={GITHUB_URL} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-xl px-4 py-3 text-[15px] font-medium text-fg-2 transition hover:bg-surface-2 hover:text-fg"
            >
              <Github className="h-4 w-4" />Código aberto no GitHub
            </a>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link href="/login" onClick={() => setOpen(false)} className="flex h-11 items-center justify-center rounded-xl border border-line-2 text-sm font-medium text-fg hover:bg-surface-2">Entrar</Link>
              <Link href="/cadastro" onClick={() => setOpen(false)} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-brand text-sm font-medium text-white">Teste grátis<ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
