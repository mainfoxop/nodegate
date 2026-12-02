'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { Building2, ChevronRight } from 'lucide-react';
import { fetcher } from '@/lib/api';
import { qs, type OrgRow } from '@/lib/admin';
import { dateTime, num, timeAgo } from '@/lib/format';
import { Card, Empty, PageHeader, SearchInput, Segmented, Select, StatusDot } from '@/components/ui';
import { OrgStatusBadge, Pager, PlanBadge, Skeleton, Th } from '@/components/admin/common';

const STATUS = [['', 'Todas'], ['active', 'Assinantes'], ['trial', 'Em teste'], ['expired', 'Teste vencido'], ['past_due', 'Atrasadas'], ['canceled', 'Canceladas']] as const;
const TAKE = 30;

export default function OrgsPage() {
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const [dq, setDq] = useState(q);
  const [status, setStatus] = useState(sp.get('status') ?? '');
  const [plan, setPlan] = useState('');
  const [sort, setSort] = useState('created');
  const [skip, setSkip] = useState(0);
  useEffect(() => { const t = setTimeout(() => { setDq(q); setSkip(0); }, 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setSkip(0); }, [status, plan, sort]);

  const { data } = useSWR<{ total: number; orgs: OrgRow[] }>(`/api/admin/orgs${qs({ q: dq, status, plan, sort, take: TAKE, skip })}`, fetcher, { keepPreviousData: true, refreshInterval: 15000 });

  return (
    <>
      <PageHeader eyebrow="Plataforma" title="Empresas" desc={data ? `${num(data.total)} organizaç${data.total === 1 ? 'ão cadastrada' : 'ões cadastradas'}` : 'Todas as organizações da plataforma'} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput data-admin-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, e-mail do dono ou id…" className="w-full sm:w-80" />
        <div className="no-scrollbar -mx-4 max-w-[100vw] overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Segmented value={status} onChange={setStatus} options={STATUS.map(([v, l]) => ({ value: v, label: l }))} />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Select value={plan} onChange={(e) => setPlan(e.target.value)} className="h-9 w-auto">
            <option value="">Todos os planos</option>
            {['trial', 'solo', 'team', 'pro', 'canceled', 'custom'].map((p) => <option key={p} value={p}>{p}</option>)}
          </Select>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 w-auto">
            <option value="created">Mais recentes</option><option value="name">Nome</option><option value="devices">Mais aparelhos</option><option value="lastActive">Última sessão</option>
          </Select>
        </div>
      </div>

      <Card className="overflow-hidden">
        {!data ? <Skeleton /> : !data.orgs.length ? <Empty icon={<Building2 className="h-7 w-7" />} title="Nenhuma empresa" desc="Nada bate com os filtros." /> : (
          <>
            <div className="divide-y divide-line/70 md:hidden">
              {data.orgs.map((o) => (
                <Link key={o.id} href={`/admin/empresas/${o.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2/50">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="truncate text-sm font-medium">{o.name}</span><PlanBadge plan={o.plan} /></div>
                    <div className="truncate text-xs text-fg-3">{o.owner?.email ?? '—'} · {o.online}/{o.devices} online</div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-fg-3" />
                </Link>
              ))}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="data-table w-full text-sm">
                <thead className="border-b border-line bg-bg-2/50">
                  <tr><Th className="pl-5">Empresa</Th><Th>Dono</Th><Th>Plano</Th><Th>Situação</Th><Th className="text-right">Aparelhos</Th><Th className="text-right">Equipe</Th><Th>Última sessão</Th><Th>Criada</Th><Th /></tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {data.orgs.map((o) => (
                    <tr key={o.id} className="cursor-pointer" onClick={() => (location.href = `/admin/empresas/${o.id}`)}>
                      <td className="px-4 py-3 pl-5"><Link href={`/admin/empresas/${o.id}`} className="font-medium hover:text-brand-400">{o.name}</Link><div className="font-mono text-[10px] text-fg-3">{o.id}</div></td>
                      <td className="px-4 py-3"><div className="truncate">{o.owner?.name ?? '—'}</div><div className="truncate text-xs text-fg-3">{o.owner?.email}</div></td>
                      <td className="px-4 py-3"><PlanBadge plan={o.plan} /></td>
                      <td className="px-4 py-3"><OrgStatusBadge org={o} /></td>
                      <td className="px-4 py-3 text-right tabular-nums"><span className="inline-flex items-center gap-1.5"><StatusDot online={o.online > 0} />{o.online}<span className="text-fg-3">/{o.devices}</span></span></td>
                      <td className="px-4 py-3 text-right tabular-nums">{o.members}<span className="text-fg-3">/{o.limits.seats}</span></td>
                      <td className="px-4 py-3 text-fg-2">{o.lastSessionAt ? timeAgo(o.lastSessionAt) : <span className="text-fg-3">nunca</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-fg-2">{dateTime(o.createdAt)}</td>
                      <td className="px-3 py-3 text-fg-3"><ChevronRight className="h-4 w-4" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager total={data.total} skip={skip} take={TAKE} onChange={setSkip} />
          </>
        )}
      </Card>
    </>
  );
}
