'use client';
import Link from 'next/link';
import { useState } from 'react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { Activity, Ban, Eye, Radio } from 'lucide-react';
import { api, fetcher } from '@/lib/api';
import { qs, type AdminSession } from '@/lib/admin';
import { dateTime, duration, num } from '@/lib/format';
import { PlatformIcon } from '@/components/DeviceCard';
import { Avatar, Badge, Button, Card, Empty, PageHeader, Segmented, StatusDot } from '@/components/ui';
import { Confirm, Stat, Th } from '@/components/admin/common';

const AUTH_LABEL: Record<string, string> = { ok: 'autorizada', pending: 'aguardando', denied: 'negada', password_required: 'pede senha', wrong_password: 'senha errada', consent_denied: 'recusada no aparelho' };

export default function SessionsPage() {
  const [mode, setMode] = useState<'active' | 'all'>('active');
  const [stop, setStop] = useState<AdminSession | null>(null);
  const { data, mutate } = useSWR<{ relay: { ok: boolean; rooms: number; viewers: number; mbTotal: number }; sessions: AdminSession[] }>(
    `/api/admin/sessions${qs({ active: mode === 'active', take: 200 })}`, fetcher, { refreshInterval: 5000, keepPreviousData: true });
  const live = data?.sessions.filter((s) => !s.endedAt) ?? [];

  return (
    <>
      <PageHeader eyebrow="Operação" title="Sessões remotas" desc="Quem está acessando o quê agora, em todas as empresas"
        actions={<Segmented value={mode} onChange={setMode} options={[{ value: 'active', label: <><StatusDot online />Ao vivo</> }, { value: 'all', label: 'Histórico' }]} />} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sessões abertas" value={data ? num(live.length) : '—'} icon={Activity} tone={live.length ? 'ok' : 'brand'} sub="iniciadas nas últimas 12 h sem encerrar" />
        <Stat label="Salas no relay" value={data ? num(data.relay.rooms) : '—'} icon={Radio} tone={data?.relay.ok ? 'cyan' : 'err'} sub={data ? (data.relay.ok ? 'aparelho ou técnico conectado' : 'relay fora do ar') : ''} />
        <Stat label="Pessoas assistindo" value={data ? num(data.relay.viewers) : '—'} icon={Eye} tone="brand" sub="abas de visualização conectadas" />
        <Stat label="Tráfego do relay" value={data ? `${data.relay.mbTotal} MB` : '—'} icon={Radio} tone="neutral" sub="desde a última reinicialização" />
      </div>

      <Card className="mt-6 overflow-hidden">
        {data && !data.sessions.length ? <Empty icon={<Activity className="h-7 w-7" />} title={mode === 'active' ? 'Nenhuma sessão ativa' : 'Nenhuma sessão'} desc={mode === 'active' ? 'Quando alguém abrir um aparelho, aparece aqui em até 5 segundos.' : undefined} /> : (
          <div className="overflow-x-auto"><table className="data-table w-full text-sm">
            <thead className="border-b border-line bg-bg-2/50"><tr><Th className="pl-5">Aparelho</Th><Th>Empresa</Th><Th>Técnico</Th><Th>Relay</Th><Th>Início</Th><Th>Duração</Th><Th>IP</Th><Th /></tr></thead>
            <tbody className="divide-y divide-line/70">
              {data?.sessions.map((s) => {
                const secs = Math.round(((s.endedAt ? new Date(s.endedAt).getTime() : Date.now()) - new Date(s.startedAt).getTime()) / 1000);
                return (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 pl-5"><span className="flex items-center gap-2.5"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line-2 bg-surface-2"><PlatformIcon p={s.device.platform} className="h-4 w-4 text-fg-3" /></span><span className="font-medium">{s.device.name}</span></span></td>
                    <td className="px-4 py-2.5"><Link href={`/admin/empresas/${s.org.id}`} className="hover:text-brand-400">{s.org.name}</Link></td>
                    <td className="px-4 py-2.5 text-fg-2">{s.user ? <span className="flex items-center gap-2"><Avatar name={s.user.name} className="h-6 w-6 text-[10px] ring-0 ring-offset-0" /><span><span className="block leading-tight">{s.user.name}</span><span className="text-[11px] text-fg-3">{s.user.email}</span></span></span> : (s.kind === 'SUPPORT_CODE' ? 'Suporte por código' : '—')}</td>
                    <td className="px-4 py-2.5">
                      {s.endedAt ? <span className="text-xs text-fg-3">{s.endReason === 'admin' ? 'encerrada pela administração' : s.endReason === 'user' ? 'encerrada pelo técnico' : s.endReason ?? '—'}</span>
                        : s.live ? <span className="flex items-center gap-1.5 text-xs"><Badge tone={s.live.device ? 'ok' : 'warn'}>{s.live.device ? 'aparelho na sala' : 'sem aparelho'}</Badge><Badge tone="neutral"><Eye className="h-3 w-3" />{s.live.viewers}</Badge></span>
                        : <span className="text-xs text-fg-3">{s.authStatus ? AUTH_LABEL[s.authStatus] ?? s.authStatus : 'sem sala no relay'}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-fg-2">{dateTime(s.startedAt)}</td>
                    <td className="px-4 py-2.5 tabular-nums">{s.endedAt ? duration(secs) : <Badge tone="ok"><StatusDot online className="h-1.5 w-1.5" />{duration(secs)}</Badge>}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-fg-3">{s.ip ?? '—'}</td>
                    <td className="px-3 py-2.5 text-right">{!s.endedAt && <Button variant="ghost" size="sm" className="hover:text-err" onClick={() => setStop(s)}><Ban className="h-3.5 w-3.5" />Encerrar</Button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </Card>

      <Confirm open={!!stop} onClose={() => setStop(null)} title="Encerrar sessão" confirmText="Encerrar"
        desc={<>Derruba a sessão de <b>{stop?.user?.name ?? 'suporte'}</b> em <b>{stop?.device.name}</b> ({stop?.org.name}). O técnico perde a tela na hora e o evento fica na auditoria da empresa.</>}
        onConfirm={async () => { await api(`/api/admin/sessions/${stop!.id}/stop`, { method: 'POST' }); toast.success('Sessão encerrada'); mutate(); }} />
    </>
  );
}
