'use client';
import Link from 'next/link';
import useSWR from 'swr';
import { History } from 'lucide-react';
import { fetcher } from '@/lib/api';
import { dateTime, duration } from '@/lib/format';
import { PlatformIcon } from '@/components/DeviceCard';
import { Avatar, Badge, Card, Empty, PageHeader, StatusDot } from '@/components/ui';

interface S { id: string; startedAt: string; endedAt: string | null; userName: string | null; ip: string | null; kind: string; endReason: string | null; device: { id: string; name: string; platform: string } }

export default function SessionsPage() {
  const { data } = useSWR<{ sessions: S[] }>('/api/sessions?take=200', fetcher, { refreshInterval: 10000 });
  return (
    <>
      <PageHeader eyebrow="Segurança" title="Sessões remotas" desc="Quem acessou o quê, quando e por quanto tempo" />
      <Card className="overflow-hidden">
        {data && !data.sessions.length ? <Empty icon={<History className="h-7 w-7" />} title="Nenhuma sessão ainda" desc="As sessões de acesso remoto aparecem aqui." /> : (
          <>
          {/* Celular: um cartão por sessão (a tabela não cabe na largura) */}
          <div className="divide-y divide-line/70 md:hidden">
            {data?.sessions.map((s) => (
              <Link key={s.id} href={`/painel/aparelhos/${s.device.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2/50">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-2 bg-surface-2"><PlatformIcon p={s.device.platform} className="h-4 w-4 text-fg-3" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-medium">{s.device.name}</span>
                    {s.endedAt ? <span className="shrink-0 text-xs tabular-nums text-fg-2">{duration(Math.round((new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 1000))}</span>
                      : <Badge tone="ok"><StatusDot online className="h-1.5 w-1.5" />agora</Badge>}
                  </div>
                  <div className="truncate text-xs text-fg-3">{s.userName ?? (s.kind === 'SUPPORT_CODE' ? 'Suporte por código' : '—')} · {dateTime(s.startedAt)}</div>
                </div>
              </Link>
            ))}
          </div>
          <div className="hidden overflow-x-auto md:block"><table className="data-table w-full text-sm">
            <thead className="border-b border-line bg-bg-2/50 text-left">
              <tr><th className="px-5 py-3">Aparelho</th><th className="px-4 py-3">Quem</th><th className="hidden px-4 py-3 md:table-cell">Início</th><th className="px-4 py-3">Duração</th><th className="hidden px-4 py-3 lg:table-cell">IP</th></tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {data?.sessions.map((s) => (
                <tr key={s.id}>
                  <td className="px-5 py-3"><Link href={`/painel/aparelhos/${s.device.id}`} className="flex items-center gap-3 font-medium hover:text-brand-400"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line-2 bg-surface-2"><PlatformIcon p={s.device.platform} className="h-4 w-4 text-fg-3" /></span>{s.device.name}</Link></td>
                  <td className="px-4 py-3 text-fg-2">{s.userName ? <span className="flex items-center gap-2"><Avatar name={s.userName} className="h-6 w-6 text-[10px] ring-0 ring-offset-0" />{s.userName}</span> : (s.kind === 'SUPPORT_CODE' ? 'Suporte por código' : '—')}</td>
                  <td className="hidden px-4 py-3 text-fg-2 md:table-cell">{dateTime(s.startedAt)}</td>
                  <td className="px-4 py-3">{s.endedAt ? duration(Math.round((new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 1000)) : <Badge tone="ok"><StatusDot online className="h-1.5 w-1.5" />em andamento</Badge>}</td>
                  <td className="hidden px-4 py-3 font-mono text-xs text-fg-3 lg:table-cell">{s.ip ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          </>
        )}
      </Card>
    </>
  );
}
