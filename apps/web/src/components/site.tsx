'use client';
import { useEffect, useRef, useState } from 'react';
import { Play, Pause } from 'lucide-react';
import { cn } from '@/components/ui';

/**
 * Revela o conteúdo quando entra na viewport (fade + sobe curto).
 * - O que já está visível ao carregar aparece na hora (sem "tela vazia" na primeira dobra).
 * - Respeita "reduzir movimento" do sistema e funciona sem IntersectionObserver.
 * - O conteúdo existe no HTML desde o início (bom para SEO).
 */
export function Reveal({ children, delay = 0, className, y = 14 }: { children: React.ReactNode; delay?: number; className?: string; y?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  // 'idle' = ainda não sabemos (SSR); 'hidden' = abaixo da dobra aguardando; 'shown' = visível.
  const [state, setState] = useState<'idle' | 'hidden' | 'shown'>('idle');
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const r = el.getBoundingClientRect();
    if (reduce || typeof IntersectionObserver === 'undefined' || r.top < window.innerHeight * 0.92) { setState('shown'); return; }
    setState('hidden');
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setState('shown'); io.disconnect(); } },
      { threshold: 0.08, rootMargin: '0px 0px -6% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const hidden = state === 'hidden';
  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: hidden ? 0 : 1,
        transform: hidden ? `translateY(${y}px)` : 'none',
        transition: state === 'shown' ? `opacity .5s cubic-bezier(.2,.7,.2,1) ${delay}ms, transform .5s cubic-bezier(.2,.7,.2,1) ${delay}ms` : undefined,
      }}
    >
      {children}
    </div>
  );
}

/** Contador que anima do 0 ao valor quando aparece. Aceita sufixo/prefixo e texto fixo. */
export function Counter({ to, suffix = '', prefix = '', text, duration = 1400 }: { to?: number; suffix?: string; prefix?: string; text?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (text !== undefined || to === undefined) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setVal(Math.round(to * eased));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [to, text, duration]);
  return <span ref={ref}>{text ?? `${prefix}${val.toLocaleString('pt-BR')}${suffix}`}</span>;
}

/** Cartão de screenshot com leve inclinação 3D que segue o mouse. */
export function TiltShot({ src, alt, badge }: { src: string; alt: string; badge?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(1200px) rotateY(${px * 6}deg) rotateX(${-py * 6}deg)`;
  };
  const reset = () => { if (ref.current) ref.current.style.transform = 'perspective(1200px)'; };
  return (
    <div className="group relative" onMouseMove={onMove} onMouseLeave={reset}>
      <div className="absolute -inset-6 rounded-[32px] bg-gradient-to-br from-brand/25 via-cyan/10 to-transparent opacity-60 blur-2xl transition group-hover:opacity-100" />
      <div ref={ref} className="relative rounded-2xl bg-gradient-to-br from-brand/60 via-line-2 to-cyan/40 p-px shadow-[0_40px_100px_-40px_rgba(10,92,255,.55)] transition-transform duration-200 will-change-transform" style={{ transform: 'perspective(1200px)' }}>
        <div className="overflow-hidden rounded-[15px] bg-surface">
          <div className="flex items-center gap-2 border-b border-line bg-bg-2 px-4 py-3">
            <span className="h-3 w-3 rounded-full bg-err/70" /><span className="h-3 w-3 rounded-full bg-warn/70" /><span className="h-3 w-3 rounded-full bg-ok/70" />
            {badge && <span className="ml-3 truncate rounded-md bg-surface px-3 py-1 font-mono text-[11px] text-fg-3">{badge}</span>}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className="block w-full brightness-110 contrast-[1.04]" loading="lazy" width={1568} height={744} />
        </div>
      </div>
    </div>
  );
}

/** Player do vídeo explicativo com poster, play/pause e capítulos clicáveis. */
export function VideoPlayer({ src, poster, chapters }: { src: string; poster: string; chapters: { label: string; at: number }[] }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [active, setActive] = useState(0);
  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) { v.play(); setPlaying(true); } else { v.pause(); setPlaying(false); }
  };
  const seek = (i: number) => {
    const v = ref.current;
    if (!v) return;
    v.currentTime = chapters[i].at + 0.01;
    setActive(i);
    v.play(); setPlaying(true);
  };
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const onTime = () => {
      const t = v.currentTime;
      let i = 0;
      for (let k = 0; k < chapters.length; k++) if (t >= chapters[k].at) i = k;
      setActive(i);
    };
    const onEnd = () => setPlaying(false);
    v.addEventListener('timeupdate', onTime);
    v.addEventListener('ended', onEnd);
    return () => { v.removeEventListener('timeupdate', onTime); v.removeEventListener('ended', onEnd); };
  }, [chapters]);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
      <div className="relative overflow-hidden rounded-2xl border border-line-2 bg-black shadow-2xl">
        <video ref={ref} src={src} poster={poster} playsInline preload="metadata" className="block aspect-video w-full" onClick={toggle} />
        <button onClick={toggle} className={cn('absolute inset-0 grid place-items-center transition', playing ? 'opacity-0 hover:opacity-100' : 'opacity-100')}>
          <span className="grid h-20 w-20 place-items-center rounded-full bg-white/95 text-brand-900 shadow-xl backdrop-blur transition hover:scale-105">
            {playing ? <Pause className="h-8 w-8" /> : <Play className="ml-1 h-8 w-8" />}
          </span>
        </button>
      </div>
      <div className="flex flex-col gap-2">
        <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-fg-3">Capítulos</div>
        {chapters.map((c, i) => (
          <button key={c.label} onClick={() => seek(i)}
            className={cn('flex items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition',
              active === i ? 'border-brand/50 bg-brand/10 text-fg' : 'border-line bg-surface text-fg-2 hover:border-line-2 hover:bg-surface-2')}>
            <span className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold', active === i ? 'bg-gradient-brand text-white' : 'bg-surface-3 text-fg-3')}>{i + 1}</span>
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}
