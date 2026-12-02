'use client';
import Link from 'next/link';
import { Check, Monitor, MonitorPlay, Smartphone, Tv } from 'lucide-react';
import type { Device } from '@/lib/types';
import { PLATFORM_LABEL, timeAgo } from '@/lib/format';
import { cn, StatusDot } from './ui';

export function PlatformIcon({ p, className }: { p: string; className?: string }) {
  const I = p === 'WINDOWS' ? Monitor : p === 'ANDROID_TV' ? Tv : Smartphone;
  return <I className={className} />;
}

export function Thumb({ d, className }: { d: Device; className?: string }) {
  const portrait = d.platform === 'ANDROID' && (d.info?.screen?.h ?? 0) > (d.info?.screen?.w ?? 1);
  return (
    <div className={cn('relative overflow-hidden bg-[radial-gradient(ellipse_at_center,#0e1a3d,#050a1a)]', className)}>
      {d.thumbnailAt ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/devices/${d.id}/thumbnail?t=${new Date(d.thumbnailAt).getTime()}`} alt=""
          className={cn('h-full w-full', portrait ? 'object-contain' : 'object-cover', !d.online && 'opacity-40 grayscale')} loading="lazy" />
      ) : (
        <div className="grid h-full w-full place-items-center">
          <PlatformIcon p={d.platform} className="h-10 w-10 text-line-2" />
        </div>
      )}
    </div>
  );
}

export function DeviceCard({ d, selected, onSelect, selecting }: { d: Device; selected: boolean; onSelect: () => void; selecting: boolean }) {
  return (
    <div className={cn('surface-card group relative overflow-hidden rounded-2xl transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_44px_-18px_rgba(10,92,255,.55)]',
      selected ? '!border-brand ring-2 ring-brand/30' : 'hover:!border-line-2')}>
      <Link href={`/painel/aparelhos/${d.id}`} className="block">
        <div className="relative aspect-video">
          <Thumb d={d} className="h-full w-full" />
          <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent" />
          <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/5" />
          <div className={cn('absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-1 text-[11px] font-medium backdrop-blur', d.online ? 'text-ok' : 'text-fg-2')}>
            <StatusDot online={d.online} />
            {d.online ? 'Online' : timeAgo(d.lastSeenAt)}
          </div>
          {d.group && (
            <div className="absolute right-3 top-3 rounded-full px-2 py-1 text-[11px] font-medium text-white backdrop-blur" style={{ background: d.group.color + 'cc' }}>{d.group.name}</div>
          )}
        </div>
      </Link>
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line-2 bg-gradient-to-b from-surface-3 to-surface-2 text-fg-2"><PlatformIcon p={d.platform} className="h-[18px] w-[18px]" /></div>
        <div className="min-w-0 flex-1">
          <Link href={`/painel/aparelhos/${d.id}`} className="block truncate text-sm font-semibold hover:text-brand-400">{d.name}</Link>
          <div className="truncate text-xs text-fg-3">{PLATFORM_LABEL[d.platform]}{d.model ? ` · ${d.model}` : ''}</div>
        </div>
        {d.online && (
          <Link href={`/painel/aparelhos/${d.id}/remoto`} title="Acessar"
            className="grid h-9 w-9 place-items-center rounded-xl border border-brand/30 bg-brand/15 text-brand-400 transition hover:bg-gradient-brand hover:text-white sm:opacity-0 sm:group-hover:opacity-100">
            <MonitorPlay className="h-[18px] w-[18px]" />
          </Link>
        )}
      </div>
      <button onClick={onSelect} aria-label="Selecionar"
        className={cn('absolute bottom-[60px] left-3 grid h-6 w-6 place-items-center rounded-md border transition',
          selected ? 'border-brand bg-brand text-white' : 'border-white/40 bg-black/40 text-transparent', selecting || selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}>
        <Check className="h-4 w-4" />
      </button>
    </div>
  );
}
