'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/components/ui';

/** Barra fixa de conversão no celular: aparece depois do hero e some perto do rodapé. */
export function MobileCta() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => {
      const nearEnd = window.innerHeight + window.scrollY > document.body.scrollHeight - 700;
      setShow(window.scrollY > 640 && !nearEnd);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return (
    <div className={cn('fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-bg-2/90 px-4 pt-3 backdrop-blur-xl transition-transform duration-300 md:hidden',
      show ? 'translate-y-0' : 'translate-y-full')}
      style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }} aria-hidden={!show}>
      <div className="flex items-center gap-2">
        <a href="#precos" className="flex h-11 flex-1 items-center justify-center rounded-xl border border-line-2 text-sm font-medium text-fg" tabIndex={show ? 0 : -1}>Ver planos</a>
        <Link href="/cadastro" className="flex h-11 flex-[1.4] items-center justify-center gap-1.5 rounded-xl bg-gradient-brand text-sm font-semibold text-white" tabIndex={show ? 0 : -1}>
          Testar grátis<ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
