'use client';
/**
 * Gráficos leves do painel admin (SVG puro, uma série por gráfico, tooltip no hover).
 * Cores: marca para magnitude; texto sempre nos tons de texto, nunca na cor da série.
 */
import { useId, useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/components/ui';

export interface Point { day: string; n: number }

const fmtDay = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
};

function Tip({ x, children }: { x: number; children: ReactNode }) {
  return (
    <div className="chart-tip rounded-lg border border-line-2 bg-surface px-2.5 py-1.5 text-xs shadow-xl" style={{ left: `${x}%`, top: 0 }}>
      {children}
    </div>
  );
}

/** Linha com área suave: tendência diária. Altura fixa, largura fluida. */
export function Sparkline({ data, height = 72, tone = 'brand', className, label }:
  { data: Point[]; height?: number; tone?: 'brand' | 'cyan' | 'ok' | 'warn'; className?: string; label?: string }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const W = 100, H = height;
  const max = Math.max(1, ...data.map((p) => p.n));
  const pts = data.map((p, i) => [data.length > 1 ? (i / (data.length - 1)) * W : W / 2, H - 4 - (p.n / max) * (H - 10)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  const area = `${line} L${W},${H} L0,${H} Z`;
  const color = { brand: 'var(--color-brand-400)', cyan: 'var(--color-cyan)', ok: 'var(--color-ok)', warn: 'var(--color-warn)' }[tone];
  const hp = hover !== null ? pts[hover] : null;
  return (
    <div className={cn('relative', className)} style={{ height }}
      onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.round(((e.clientX - r.left) / r.width) * (data.length - 1))); }}
      onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full overflow-visible" aria-label={label}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
        {hp && <>
          <line x1={hp[0]} x2={hp[0]} y1="0" y2={H} stroke="var(--color-line-2)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <circle cx={hp[0]} cy={hp[1]} r="3.5" fill={color} stroke="var(--color-surface)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </>}
      </svg>
      {hover !== null && data[hover] && (
        <Tip x={(hover / Math.max(1, data.length - 1)) * 100}>
          <div className="font-medium tabular-nums">{data[hover].n.toLocaleString('pt-BR')}</div>
          <div className="text-fg-3">{fmtDay(data[hover].day)}</div>
        </Tip>
      )}
    </div>
  );
}

/** Colunas diárias (ex.: cadastros por dia) com cantos arredondados no topo e espaço entre barras. */
export function Columns({ data, height = 120, tone = 'brand', className, label }:
  { data: Point[]; height?: number; tone?: 'brand' | 'cyan' | 'ok' | 'warn'; className?: string; label?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((p) => p.n));
  const color = { brand: 'bg-brand-400', cyan: 'bg-cyan', ok: 'bg-ok', warn: 'bg-warn' }[tone];
  const ticks = useMemo(() => [max, Math.round(max / 2), 0], [max]);
  return (
    <div className={cn('relative', className)} aria-label={label}>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex w-8 flex-col justify-between text-[10px] tabular-nums text-fg-3" style={{ height }}>
        {ticks.map((t, i) => <span key={i} className="text-right leading-none">{t}</span>)}
      </div>
      <div className="relative mr-10 flex items-end gap-[2px]" style={{ height }} onMouseLeave={() => setHover(null)}>
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-line/70" />
        {data.map((p, i) => (
          <div key={p.day} className="group relative flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
            <div className={cn('w-full rounded-t-[4px] transition-opacity', color, hover !== null && hover !== i && 'opacity-50')}
              style={{ height: `${Math.max(p.n ? 3 : 1, (p.n / max) * 100)}%`, opacity: p.n ? undefined : 0.25 }} />
          </div>
        ))}
        {hover !== null && data[hover] && (
          <Tip x={((hover + 0.5) / data.length) * 100}>
            <div className="font-medium tabular-nums">{data[hover].n.toLocaleString('pt-BR')}</div>
            <div className="text-fg-3">{fmtDay(data[hover].day)}</div>
          </Tip>
        )}
      </div>
      <div className="mr-10 mt-1.5 flex justify-between text-[10px] text-fg-3">
        <span>{data[0] ? fmtDay(data[0].day) : ''}</span>
        <span>{data.at(-1) ? fmtDay(data.at(-1)!.day) : ''}</span>
      </div>
    </div>
  );
}

/** Lista de barras horizontais com rótulo e valor (distribuições: planos, plataformas, versões). */
export function BarList({ items, className, format = (n) => n.toLocaleString('pt-BR') }:
  { items: { label: ReactNode; value: number; tone?: 'brand' | 'cyan' | 'ok' | 'warn' | 'neutral'; hint?: ReactNode }[]; className?: string; format?: (n: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  const color = { brand: 'bg-gradient-brand', cyan: 'bg-cyan', ok: 'bg-ok', warn: 'bg-warn', neutral: 'bg-fg-3' };
  return (
    <div className={cn('space-y-3', className)}>
      {items.map((it, i) => (
        <div key={i}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 truncate text-fg-2">{it.label}{it.hint && <span className="text-xs text-fg-3">{it.hint}</span>}</span>
            <span className="shrink-0 font-medium tabular-nums">{format(it.value)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3/80">
            <div className={cn('h-full rounded-full transition-[width] duration-700 ease-out', color[it.tone ?? 'brand'])} style={{ width: `${(it.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
      {!items.length && <div className="py-4 text-center text-sm text-fg-3">Sem dados</div>}
    </div>
  );
}
