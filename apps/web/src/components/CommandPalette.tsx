'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { ArrowRight, CornerDownLeft, MonitorPlay, Search } from 'lucide-react';
import { fetcher } from '@/lib/api';
import { PLATFORM_LABEL } from '@/lib/format';
import type { Device } from '@/lib/types';
import { PlatformIcon } from './DeviceCard';
import { cn, StatusDot } from './ui';

export interface PaletteLink { href: string; label: string; icon: React.ElementType }

type Item = { key: string; href: string; label: string; sub?: string; icon: React.ReactNode; section: string };

/** Busca rápida (Ctrl/⌘ + K): páginas do painel e aparelhos da conta. */
export function CommandPalette({ open, onClose, links }: { open: boolean; onClose: () => void; links: PaletteLink[] }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { data } = useSWR<{ devices: Device[] }>(open ? '/api/devices' : null, fetcher);

  useEffect(() => { if (open) { setQ(''); setIdx(0); setTimeout(() => inputRef.current?.focus(), 10); } }, [open]);

  const items = useMemo<Item[]>(() => {
    const n = q.trim().toLowerCase();
    const match = (...v: (string | null | undefined)[]) => !n || v.some((x) => x?.toLowerCase().includes(n));
    const pages = links.filter((l) => match(l.label)).map<Item>((l) => ({
      key: l.href, href: l.href, label: l.label, section: 'Páginas', icon: <l.icon className="h-4 w-4" />,
    }));
    const devs = (data?.devices ?? [])
      .filter((d) => match(d.name, d.model, d.manufacturer, d.lastIp, d.telemetry?.ipLocal, ...d.tags))
      .sort((a, b) => Number(b.online) - Number(a.online))
      .slice(0, 8)
      .flatMap<Item>((d) => {
        const base: Item = {
          key: d.id, href: `/painel/aparelhos/${d.id}`, label: d.name, section: 'Aparelhos',
          sub: [PLATFORM_LABEL[d.platform], d.model].filter(Boolean).join(' · '),
          icon: <span className="relative"><PlatformIcon p={d.platform} className="h-4 w-4" /><StatusDot online={d.online} className="absolute -bottom-0.5 -right-1 h-1.5 w-1.5 ring-2 ring-surface" /></span>,
        };
        return d.online
          ? [base, { key: d.id + ':r', href: `/painel/aparelhos/${d.id}/remoto`, label: `Acessar ${d.name}`, section: 'Aparelhos', sub: 'Acesso remoto', icon: <MonitorPlay className="h-4 w-4 text-cyan-300" /> }]
          : [base];
      });
    return [...pages, ...devs];
  }, [q, links, data]);

  useEffect(() => { setIdx(0); }, [q]);
  useEffect(() => { listRef.current?.querySelector(`[data-i="${idx}"]`)?.scrollIntoView({ block: 'nearest' }); }, [idx]);

  if (!open) return null;

  const go = (it?: Item) => { if (!it) return; onClose(); router.push(it.href); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(items[idx]); }
    else if (e.key === 'Escape') onClose();
  };

  let lastSection = '';
  return (
    <div className="anim-fade fixed inset-0 z-[60] flex items-start justify-center bg-[#020512]/70 p-4 pt-[12vh] backdrop-blur-md" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="anim-pop relative w-full max-w-xl overflow-hidden rounded-2xl border border-line-2 bg-surface shadow-[0_30px_80px_-20px_rgba(0,0,0,.85),inset_0_1px_0_rgba(255,255,255,.06)]" onKeyDown={onKey}>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan/50 to-transparent" />
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 shrink-0 text-fg-3" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar páginas, aparelhos, IPs ou tags…"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-3" />
          <span className="kbd">Esc</span>
        </div>
        <div ref={listRef} className="max-h-[52vh] overflow-y-auto p-2">
          {items.length === 0 && <div className="px-4 py-10 text-center text-sm text-fg-3">Nada encontrado para “{q}”</div>}
          {items.map((it, i) => {
            const header = it.section !== lastSection ? (lastSection = it.section) : null;
            return (
              <div key={it.key}>
                {header && <div className="px-3 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{header}</div>}
                <button data-i={i} onMouseMove={() => setIdx(i)} onClick={() => go(it)}
                  className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors', i === idx ? 'bg-brand/15 text-fg' : 'text-fg-2')}>
                  <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg border', i === idx ? 'border-brand/40 bg-brand/15 text-brand-400' : 'border-line bg-surface-2 text-fg-3')}>{it.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{it.label}</span>
                    {it.sub && <span className="block truncate text-xs text-fg-3">{it.sub}</span>}
                  </span>
                  {i === idx ? <CornerDownLeft className="h-4 w-4 text-fg-3" /> : <ArrowRight className="h-4 w-4 text-transparent" />}
                </button>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-4 border-t border-line bg-bg-2/60 px-4 py-2.5 text-[11px] text-fg-3">
          <span className="flex items-center gap-1.5"><span className="kbd">↑</span><span className="kbd">↓</span>navegar</span>
          <span className="flex items-center gap-1.5"><span className="kbd">↵</span>abrir</span>
        </div>
      </div>
    </div>
  );
}
