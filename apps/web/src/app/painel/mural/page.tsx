'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Grid2x2, Grid3x3, LayoutGrid, Maximize, MonitorPlay, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { useDevices, useGroups } from '@/lib/hooks';
import { timeAgo } from '@/lib/format';
import { Thumb } from '@/components/DeviceCard';
import { Button, PageHeader, Segmented, StatusDot } from '@/components/ui';

/** Mural: várias telas lado a lado, atualizadas por miniaturas periódicas (leve para a rede). */
export default function WallPage() {
  const [group, setGroup] = useState('');
  const [cols, setCols] = useState(4);
  const [interval, setIntervalS] = useState(15);
  const { data, mutate } = useDevices({ group: group || undefined });
  const { data: groups } = useGroups();
  const devices = data?.devices ?? [];

  useEffect(() => {
    const tick = () => {
      devices.filter((d) => d.online).forEach((d) => api(`/api/devices/${d.id}/thumbnail/refresh`, { method: 'POST' }).catch(() => {}));
      setTimeout(() => mutate(), 2500);
    };
    tick();
    const t = setInterval(tick, interval * 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interval, group, devices.length]);

  return (
    <div id="mural" className="[&:fullscreen]:overflow-auto [&:fullscreen]:bg-bg [&:fullscreen]:p-6">
      <PageHeader title="Mural de telas" desc={`${devices.filter((d) => d.online).length} de ${devices.length} online · atualiza a cada ${interval}s`}
        actions={<>
          <select value={group} onChange={(e) => setGroup(e.target.value)} className="h-9 rounded-xl border border-line bg-bg-2/70 px-3 text-sm outline-none transition hover:border-line-2 focus:border-brand">
            <option value="">Todos os grupos</option>
            {groups?.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <select value={interval} onChange={(e) => setIntervalS(+e.target.value)} className="h-9 rounded-xl border border-line bg-bg-2/70 px-3 text-sm outline-none transition hover:border-line-2 focus:border-brand">
            {[5, 10, 15, 30, 60].map((s) => <option key={s} value={s}>a cada {s}s</option>)}
          </select>
          <Segmented value={cols} onChange={setCols} className="[&_button]:px-2 [&_button]:py-1"
            options={([[2, Grid2x2], [3, Grid3x3], [4, LayoutGrid], [6, LayoutGrid]] as const).map(([n, Icon]) => ({ value: n, title: `${n} colunas`, label: <><Icon className="h-3.5 w-3.5" />{n}</> }))} />
          <Button variant="outline" size="sm" title="Tela cheia" onClick={() => document.getElementById('mural')?.requestFullscreen()}><Maximize className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" title="Atualizar" onClick={() => mutate()}><RefreshCw className="h-4 w-4" /></Button>
        </>} />
      <div className="grid gap-3 max-sm:!grid-cols-1" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {devices.map((d) => (
          <Link key={d.id} href={`/painel/aparelhos/${d.id}/remoto`} className="group relative overflow-hidden rounded-xl border border-line bg-bg-2 transition duration-200 hover:border-brand/50 hover:shadow-[0_16px_40px_-18px_rgba(10,92,255,.6)]">
            <Thumb d={d} className="aspect-video w-full" />
            <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/85 to-transparent px-3 pb-2 pt-6 text-xs">
              <StatusDot online={d.online} /><span className="truncate font-medium">{d.name}</span>
              <span className="ml-auto shrink-0 text-fg-3">{d.thumbnailAt ? timeAgo(d.thumbnailAt) : ''}</span>
            </div>
            <div className="absolute inset-0 grid place-items-center bg-black/0 transition group-hover:bg-black/40">
              <MonitorPlay className="h-8 w-8 text-white opacity-0 transition group-hover:opacity-100" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
