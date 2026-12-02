'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import useSWRInfinite from 'swr/infinite';
import { CreditCard, LogIn, MonitorPlay, MonitorSmartphone, ShieldAlert, ShieldCheck, Terminal, Users } from 'lucide-react';
import { fetcher } from '@/lib/api';
import { qs, type AdminAudit } from '@/lib/admin';
import { actionLabel, dateTime } from '@/lib/format';
import { Button, Card, cn, Empty, Input, PageHeader, Segmented } from '@/components/ui';

function icon(a: string) {
  if (a.startsWith('admin.')) return [ShieldAlert, 'border-warn/30 bg-warn/10 text-warn'] as const;
  if (a.startsWith('remote.')) return [MonitorPlay, 'border-cyan/30 bg-cyan/10 text-cyan-300'] as const;
  if (a.startsWith('device.cmd.')) return [Terminal, 'border-brand/30 bg-brand/10 text-brand-400'] as const;
  if (a.startsWith('device.') || a.startsWith('pairing.')) return [MonitorSmartphone, 'border-brand/30 bg-brand/10 text-brand-400'] as const;
  if (a.startsWith('auth.') || a.startsWith('account.')) return [LogIn, 'border-line-2 bg-surface-2 text-fg-3'] as const;
  if (a.startsWith('team.')) return [Users, 'border-ok/30 bg-ok/10 text-ok'] as const;
  if (a.startsWith('billing.')) return [CreditCard, 'border-ok/30 bg-ok/10 text-ok'] as const;
  return [ShieldCheck, 'border-line-2 bg-surface-2 text-fg-3'] as const;
}

const FILTERS = [['', 'Tudo'], ['admin.', 'Administração'], ['remote.', 'Acesso remoto'], ['device.cmd.', 'Comandos'], ['device.', 'Aparelhos'], ['auth.', 'Login'], ['account.', 'Cadastros'], ['team.', 'Equipe'], ['billing.', 'Cobrança']];
const PAGE = 50;

export default function GlobalAuditPage() {
  const sp = useSearchParams();
  const [action, setAction] = useState('');
  const [orgId, setOrgId] = useState(sp.get('orgId') ?? '');
  const [dOrg, setDOrg] = useState(orgId);
  useEffect(() => { const t = setTimeout(() => setDOrg(orgId.trim()), 300); return () => clearTimeout(t); }, [orgId]);

  const { data, size, setSize, isValidating } = useSWRInfinite<{ logs: AdminAudit[] }>((i, prev) => {
    if (prev && prev.logs.length < PAGE) return null;
    const before = prev?.logs.at(-1)?.createdAt;
    return `/api/admin/audit${qs({ take: PAGE, action, orgId: dOrg, before: i && before ? before : undefined })}`;
  }, fetcher, { refreshInterval: 15000 });
  const logs = data?.flatMap((d) => d.logs) ?? [];
  const more = data && data.at(-1)!.logs.length === PAGE;

  return (
    <>
      <PageHeader eyebrow="Operação" title="Auditoria global" desc="Tudo que acontece em todas as empresas, inclusive ações da administração" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="no-scrollbar -mx-4 max-w-[100vw] overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Segmented value={action} onChange={setAction} options={FILTERS.map(([v, l]) => ({ value: v, label: l }))} />
        </div>
        <Input data-admin-search value={orgId} onChange={(e) => setOrgId(e.target.value)} placeholder="Filtrar por id da empresa" className="h-9 w-full font-mono text-xs sm:w-72" />
      </div>
      <Card className="overflow-hidden">
        {data && !logs.length ? <Empty icon={<ShieldCheck className="h-7 w-7" />} title="Nada registrado" /> : (
          <div className="divide-y divide-line/70">
            {!data && Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton m-3 h-9 rounded-lg" />)}
            {logs.map((l) => {
              const [I, c] = icon(l.action);
              const admin = l.meta && typeof l.meta.admin === 'string' ? l.meta.admin : null;
              return (
                <div key={l.id} className="grid grid-cols-[32px_1fr] gap-x-3 gap-y-1 px-5 py-3 text-sm transition-colors hover:bg-surface-2/40 md:grid-cols-[32px_180px_1fr_150px_auto] md:items-center md:gap-4">
                  <span className={cn('row-span-2 grid h-8 w-8 place-items-center rounded-full border md:row-span-1', c)}><I className="h-3.5 w-3.5" /></span>
                  <Link href={`/admin/empresas/${l.org.id}`} className="truncate font-medium hover:text-brand-400">{l.org.name}</Link>
                  <span className="min-w-0 truncate">
                    {l.user && <b className="font-medium">{l.user.name} </b>}<span className="text-fg-2">{actionLabel(l.action)}</span>
                    {l.deviceName && <span className="text-fg-2"> · {l.deviceName}</span>}
                    {l.meta && typeof l.meta.cmd === 'string' && <code className="ml-2 rounded bg-surface-3 px-1.5 py-0.5 font-mono text-xs text-cyan">{l.meta.cmd}</code>}
                    {admin && <span className="ml-2 rounded bg-warn/15 px-1.5 py-0.5 text-[11px] text-warn">{admin}</span>}
                  </span>
                  <span className="text-xs text-fg-3 md:text-right">{dateTime(l.createdAt)}</span>
                  <span className="hidden font-mono text-xs text-fg-3 md:block">{l.ip ?? ''}</span>
                </div>
              );
            })}
          </div>
        )}
      </Card>
      {more && <div className="mt-4 text-center"><Button variant="outline" loading={isValidating} onClick={() => setSize(size + 1)}>Carregar mais</Button></div>}
    </>
  );
}
