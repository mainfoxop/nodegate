'use client';
import { useState } from 'react';
import useSWRInfinite from 'swr/infinite';
import { LogIn, MonitorPlay, MonitorSmartphone, ShieldCheck, Terminal, Users } from 'lucide-react';
import { fetcher } from '@/lib/api';
import { actionLabel, dateTime } from '@/lib/format';
import type { AuditEntry } from '@/lib/types';
import { Button, Card, cn, Empty, PageHeader, Segmented } from '@/components/ui';

function icon(a: string) {
  if (a.startsWith('remote.')) return [MonitorPlay, 'border-cyan/30 bg-cyan/10 text-cyan-300'] as const;
  if (a.startsWith('device.cmd.')) return [Terminal, 'border-brand/30 bg-brand/10 text-brand-400'] as const;
  if (a.startsWith('device.') || a.startsWith('pairing.')) return [MonitorSmartphone, 'border-brand/30 bg-brand/10 text-brand-400'] as const;
  if (a.startsWith('auth.')) return [LogIn, 'border-line-2 bg-surface-2 text-fg-3'] as const;
  if (a.startsWith('team.')) return [Users, 'border-ok/30 bg-ok/10 text-ok'] as const;
  return [ShieldCheck, 'border-line-2 bg-surface-2 text-fg-3'] as const;
}

const FILTERS = [['', 'Tudo'], ['remote.', 'Acesso remoto'], ['device.cmd.', 'Comandos'], ['device.', 'Aparelhos'], ['auth.', 'Login'], ['team.', 'Equipe']];

export default function AuditPage() {
  const [action, setAction] = useState('');
  const { data, size, setSize, isValidating } = useSWRInfinite<{ logs: AuditEntry[] }>((i, prev) => {
    if (prev && prev.logs.length < 50) return null;
    const before = prev?.logs.at(-1)?.createdAt;
    return `/api/audit?take=50${action ? `&action=${action}` : ''}${i && before ? `&before=${encodeURIComponent(before)}` : ''}`;
  }, fetcher);
  const logs = data?.flatMap((d) => d.logs) ?? [];
  const more = data && data.at(-1)!.logs.length === 50;

  return (
    <>
      <PageHeader eyebrow="Segurança" title="Auditoria" desc="Registro de tudo que acontece na conta" />
      <div className="no-scrollbar -mx-4 mb-4 max-w-[100vw] overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Segmented value={action} onChange={setAction} options={FILTERS.map(([v, l]) => ({ value: v, label: l }))} />
      </div>
      <Card className="overflow-hidden">
        {data && !logs.length ? <Empty icon={<ShieldCheck className="h-7 w-7" />} title="Nada registrado" /> : (
          <div className="divide-y divide-line">
            {logs.map((l) => (
              <div key={l.id} className="grid grid-cols-[32px_1fr] gap-x-3 gap-y-1 px-5 py-3 text-sm transition-colors hover:bg-surface-2/40 sm:grid-cols-[32px_1fr_150px_auto] sm:items-center sm:gap-4">
                {(() => { const [I, c] = icon(l.action); return <span className={cn('row-span-2 grid h-8 w-8 place-items-center rounded-full border sm:row-span-1', c)}><I className="h-3.5 w-3.5" /></span>; })()}
                <span className="min-w-0">
                  <b className="font-medium">{l.userName ?? 'Sistema'}</b> <span className="text-fg-2">{actionLabel(l.action)}</span>
                  {l.deviceName && <span className="text-fg-2"> · {l.deviceName}</span>}
                  {l.meta && typeof l.meta.cmd === 'string' && <code className="ml-2 rounded bg-surface-3 px-1.5 py-0.5 font-mono text-xs text-cyan">{l.meta.cmd}</code>}
                </span>
                <span className="text-xs text-fg-3 sm:text-right">{dateTime(l.createdAt)}</span>
                <span className="hidden font-mono text-xs text-fg-3 sm:block">{l.ip ?? ''}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
      {more && <div className="mt-4 text-center"><Button variant="outline" loading={isValidating} onClick={() => setSize(size + 1)}>Carregar mais</Button></div>}
    </>
  );
}
