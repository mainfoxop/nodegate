'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { toast } from 'sonner';
import { MonitorSmartphone, Trash2, Unplug } from 'lucide-react';
import { api, fetcher } from '@/lib/api';
import { qs, type AdminDevice } from '@/lib/admin';
import { dateTime, mb, num, PLATFORM_LABEL, timeAgo, uptime } from '@/lib/format';
import { PlatformIcon } from '@/components/DeviceCard';
import { Badge, Button, Card, Empty, PageHeader, SearchInput, Segmented, Select, StatusDot } from '@/components/ui';
import { Confirm, Pager, PlanBadge, Skeleton, Th } from '@/components/admin/common';

const TAKE = 30;

export default function DevicesPage() {
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const [dq, setDq] = useState(q);
  const [status, setStatus] = useState(sp.get('status') ?? '');
  const [platform, setPlatform] = useState(sp.get('platform') ?? '');
  const [version, setVersion] = useState('');
  const [skip, setSkip] = useState(0);
  const [confirm, setConfirm] = useState<{ kind: 'disconnect' | 'delete'; d: AdminDevice } | null>(null);
  useEffect(() => { const t = setTimeout(() => { setDq(q); setSkip(0); }, 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setSkip(0); }, [status, platform, version]);

  const { data, mutate } = useSWR<{ total: number; online: number; versions: { version: string | null; n: number }[]; devices: AdminDevice[] }>(
    `/api/admin/devices${qs({ q: dq, status, platform, version, orgId: sp.get('orgId'), take: TAKE, skip })}`, fetcher, { keepPreviousData: true, refreshInterval: 10000 });

  return (
    <>
      <PageHeader eyebrow="Plataforma" title="Aparelhos" desc={data ? `${num(data.online)} online de ${num(data.total)} ${dq || status || platform ? 'no filtro' : 'cadastrados'}` : 'Toda a frota, de todas as empresas'} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput data-admin-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, modelo, host, IP, empresa…" className="w-full sm:w-80" />
        <Segmented value={status} onChange={setStatus} options={[{ value: '', label: 'Todos' }, { value: 'online', label: <><StatusDot online />Online</> }, { value: 'offline', label: 'Offline' }]} />
        <Segmented value={platform} onChange={setPlatform} options={[{ value: '', label: 'Plataformas' }, { value: 'ANDROID_TV', label: 'TV' }, { value: 'ANDROID', label: 'Android' }, { value: 'WINDOWS', label: 'Windows' }]} />
        <Select value={version} onChange={(e) => setVersion(e.target.value)} className="ml-auto h-9 w-auto">
          <option value="">Todas as versões</option>
          {data?.versions.filter((v) => v.version).map((v) => <option key={v.version!} value={v.version!}>{v.version} · {v.n}</option>)}
        </Select>
      </div>

      <Card className="overflow-hidden">
        {!data ? <Skeleton /> : !data.devices.length ? <Empty icon={<MonitorSmartphone className="h-7 w-7" />} title="Nenhum aparelho" desc="Nada bate com os filtros." /> : (
          <>
            <div className="overflow-x-auto"><table className="data-table w-full text-sm">
              <thead className="border-b border-line bg-bg-2/50"><tr><Th className="pl-5">Aparelho</Th><Th>Empresa</Th><Th>Modelo / SO</Th><Th>Agente</Th><Th>Telemetria</Th><Th>IP</Th><Th>Visto</Th><Th /></tr></thead>
              <tbody className="divide-y divide-line/70">
                {data.devices.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-2.5 pl-5">
                      <div className="flex items-center gap-2.5">
                        <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-line-2 bg-surface-2"><PlatformIcon p={d.platform} className="h-4 w-4 text-fg-3" /><StatusDot online={d.online} className="absolute -bottom-0.5 -right-0.5 ring-2 ring-surface" /></span>
                        <div className="min-w-0"><div className="truncate font-medium">{d.name}</div><div className="truncate text-[11px] text-fg-3">{PLATFORM_LABEL[d.platform]} · <span className="font-mono">{d.id}</span></div></div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">{d.org && <Link href={`/admin/empresas/${d.org.id}`} className="flex items-center gap-2 hover:text-brand-400"><span className="max-w-[160px] truncate">{d.org.name}</span><PlanBadge plan={d.org.plan} /></Link>}</td>
                    <td className="px-4 py-2.5 text-fg-2"><div className="truncate">{[d.manufacturer, d.model].filter(Boolean).join(' ') || d.hostname || '—'}</div><div className="text-xs text-fg-3">{d.osVersion ?? ''}</div></td>
                    <td className="px-4 py-2.5 font-mono text-xs text-fg-2">{d.agentVersion ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-xs text-fg-2">
                      {d.online && d.telemetry ? <span className="flex flex-col gap-0.5">
                        {d.telemetry.cpu != null && <span className="mr-2">CPU {Math.round(d.telemetry.cpu)}%</span>}
                        {d.telemetry.memUsed != null && <span className="mr-2">RAM {mb(d.telemetry.memUsed)}{d.telemetry.memTotal ? `/${mb(d.telemetry.memTotal)}` : ''}</span>}
                        {d.telemetry.uptime != null && <span>ligado há {uptime(d.telemetry.uptime)}</span>}
                      </span> : <span className="text-fg-3">—</span>}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-fg-3">{d.lastIp ?? '—'}{d.telemetry?.ipLocal && <div>{d.telemetry.ipLocal}</div>}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-fg-2" title={d.lastSeenAt ? dateTime(d.lastSeenAt) : ''}>{d.online ? <Badge tone="ok">online {d.onlineSince ? timeAgo(new Date(d.onlineSince)).replace('há ', '· ') : ''}</Badge> : timeAgo(d.lastSeenAt)}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-1">
                        {d.online && <Button variant="ghost" size="icon" title="Derrubar conexão (o agente reconecta sozinho)" onClick={() => setConfirm({ kind: 'disconnect', d })}><Unplug className="h-4 w-4" /></Button>}
                        <Button variant="ghost" size="icon" title="Remover da plataforma" className="hover:text-err" onClick={() => setConfirm({ kind: 'delete', d })}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <Pager total={data.total} skip={skip} take={TAKE} onChange={setSkip} />
          </>
        )}
      </Card>

      <Confirm open={confirm?.kind === 'disconnect'} onClose={() => setConfirm(null)} danger={false} title="Derrubar conexão" confirmText="Derrubar"
        desc={<>Fecha o WebSocket de <b>{confirm?.d.name}</b>. O agente reconecta sozinho em segundos; útil para forçar uma nova leitura de configurações.</>}
        onConfirm={async () => { await api(`/api/admin/devices/${confirm!.d.id}/disconnect`, { method: 'POST' }); toast.success('Conexão derrubada'); mutate(); }} />
      <Confirm open={confirm?.kind === 'delete'} onClose={() => setConfirm(null)} title="Remover aparelho" word="REMOVER" confirmText="Remover"
        desc={<>Remove <b>{confirm?.d.name}</b> da empresa {confirm?.d.org?.name}. O aparelho é desvinculado e precisa de um novo código para voltar.</>}
        onConfirm={async () => { await api(`/api/admin/devices/${confirm!.d.id}`, { method: 'DELETE' }); toast.success('Aparelho removido'); mutate(); }} />
    </>
  );
}
