'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Cpu, Database, Megaphone, Radio, Server, Settings2, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSystem } from '@/lib/admin';
import { dateTime, num, uptime } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { Badge, Button, Card, CardHeader, Input, Kv, PageHeader, Select, StatusDot } from '@/components/ui';
import { Stat } from '@/components/admin/common';

const TONE_LABEL = { info: 'Informativo (azul)', warn: 'Atenção (âmbar)', err: 'Crítico (vermelho)' } as const;

export default function SystemPage() {
  const { data, mutate } = useSystem();
  const { mutate: mutateMe } = useMe();
  const [ann, setAnn] = useState({ text: '', tone: 'info' as 'info' | 'warn' | 'err', url: '', until: '' });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!data) return;
    const a = data.announcement;
    setAnn({ text: a?.text ?? '', tone: a?.tone ?? 'info', url: a?.url ?? '', until: a?.until ? a.until.slice(0, 16) : '' });
  }, [data]);

  const saveAnn = async (clear = false) => {
    setSaving(true);
    try {
      await api('/api/admin/announcement', { method: 'PUT', body: clear ? null : { text: ann.text, tone: ann.tone, url: ann.url || '', until: ann.until ? new Date(ann.until).toISOString() : null } });
      toast.success(clear ? 'Aviso removido' : 'Aviso publicado para todos os painéis');
      mutate(); mutateMe();
    } catch (e) { toast.error((e as Error).message); }
    finally { setSaving(false); }
  };

  return (
    <>
      <PageHeader eyebrow="Negócio" title="Sistema" desc="Saúde dos serviços, configuração em vigor e aviso global" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="API" value={data ? uptime(data.api.uptimeSec) : '—'} icon={Server} tone="ok" sub={data ? `no ar · Node ${data.api.node} · ${data.api.env}` : ''} />
        <Stat label="Relay de mídia" value={data ? (data.relay.ok ? 'no ar' : 'fora') : '—'} icon={Radio} tone={data?.relay.ok ? 'ok' : 'err'} sub={data ? `${data.relay.rooms} salas · ${data.relay.viewers} assistindo · ${data.relay.mbTotal} MB` : ''} />
        <Stat label="Agentes conectados" value={data ? num(data.api.agents) : '—'} icon={Cpu} tone="cyan" sub={data ? `${data.api.rssMb} MB de memória na API (${data.api.heapMb} MB heap)` : ''} />
        <Stat label="Banco de dados" value={data ? `${data.db.sizeMb} MB` : '—'} icon={Database} sub={data ? `${num(data.db.audit)} eventos de auditoria · ${num(data.db.sessions)} sessões` : ''} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader title="Aviso global" desc="Aparece no topo do painel de todos os clientes até ser removido ou vencer" icon={<Megaphone className="h-4 w-4" />}
            action={data?.announcement ? <Badge tone="ok"><StatusDot online className="h-1.5 w-1.5" />No ar</Badge> : <Badge tone="neutral">Nenhum</Badge>} />
          <form className="space-y-3 p-5" onSubmit={(e) => { e.preventDefault(); saveAnn(); }}>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-fg-2">Mensagem</span>
              <textarea value={ann.text} onChange={(e) => setAnn({ ...ann, text: e.target.value })} maxLength={300} rows={3} required placeholder="Ex.: Manutenção programada no relay sábado às 02h, com até 10 min de instabilidade."
                className="w-full rounded-xl border border-line-2 bg-bg-2/80 px-3 py-2 text-sm outline-none transition placeholder:text-fg-3 focus:border-brand focus:ring-4 focus:ring-brand/15" />
              <span className="mt-1 block text-right text-xs text-fg-3">{ann.text.length}/300</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <Select label="Tom" value={ann.tone} onChange={(e) => setAnn({ ...ann, tone: e.target.value as typeof ann.tone })}>
                {(Object.keys(TONE_LABEL) as (keyof typeof TONE_LABEL)[]).map((k) => <option key={k} value={k}>{TONE_LABEL[k]}</option>)}
              </Select>
              <Input label="Link (opcional)" type="url" value={ann.url} onChange={(e) => setAnn({ ...ann, url: e.target.value })} placeholder="https://…" />
              <Input label="Some em (opcional)" type="datetime-local" value={ann.until} onChange={(e) => setAnn({ ...ann, until: e.target.value })} />
            </div>
            {ann.text && (
              <div className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${ann.tone === 'err' ? 'border-err/30 bg-err/10 text-err' : ann.tone === 'warn' ? 'border-warn/30 bg-warn/10 text-warn' : 'border-brand/30 bg-brand/10 text-brand-400'}`}>
                <Megaphone className="h-4 w-4 shrink-0" /><span className="flex-1">{ann.text}</span>{ann.url && <span className="underline">Saiba mais</span>}
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {data?.announcement && <Button type="button" variant="danger" loading={saving} onClick={() => saveAnn(true)}><Trash2 className="h-4 w-4" />Remover aviso</Button>}
              <Button type="submit" loading={saving}><Megaphone className="h-4 w-4" />Publicar</Button>
            </div>
          </form>
        </Card>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Configuração em vigor" icon={<Settings2 className="h-4 w-4" />} />
            <div className="p-5">
              {data ? <Kv items={[
                ['Painel', data.config.appUrl], ['API pública', data.config.publicApiUrl], ['Relay', data.relay.url],
                ['Cookie', data.config.cookieDomain ?? 'mesma origem'],
                ['Teste grátis', `${data.config.trialDays} dias`], ['Sessão', `${data.config.sessionDays} dias`],
                ['Stripe', data.config.billing ? <span className="flex items-center gap-2"><Badge tone={data.config.stripeMode === 'live' ? 'ok' : 'warn'}>{data.config.stripeMode}</Badge>{data.config.webhook ? 'webhook configurado' : <span className="text-err">sem webhook</span>}</span> : <span className="text-warn">desligado</span>],
                ['Webhook de conversão', data.config.conversionWebhook ? 'ligado' : 'desligado'],
                ['Admins por ambiente', data.config.adminEmails.length ? data.config.adminEmails.join(', ') : '—'],
                ['Processo', `pid ${data.api.pid}`],
              ]} /> : <div className="skeleton h-40 rounded-xl" />}
            </div>
          </Card>

          <Card>
            <CardHeader title="Tabela de configurações" desc="Chaves guardadas no banco (segredos ficam ocultos)" icon={<Database className="h-4 w-4" />} />
            <div className="divide-y divide-line/70">
              {data?.settings.map((s) => (
                <div key={s.key} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                  <span className="w-48 shrink-0 truncate font-mono text-xs text-fg-2">{s.key}</span>
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">{s.value}</span>
                  <span className="shrink-0 text-xs text-fg-3">{dateTime(s.updatedAt)}</span>
                </div>
              ))}
              {data && !data.settings.length && <div className="py-6 text-center text-sm text-fg-3">Nenhuma configuração gravada</div>}
            </div>
          </Card>

          <Card>
            <CardHeader title="Volumes" icon={<Database className="h-4 w-4" />} />
            <div className="grid grid-cols-3 divide-x divide-line/70 p-2 text-center sm:grid-cols-6">
              {data && ([['Empresas', data.db.orgs], ['Usuários', data.db.users], ['Aparelhos', data.db.devices], ['Sessões', data.db.sessions], ['Auditoria', data.db.audit], ['Logins ativos', data.db.authSessions]] as const).map(([l, v]) => (
                <div key={l} className="px-2 py-3"><div className="font-display text-lg font-semibold tabular-nums">{num(v)}</div><div className="text-[11px] text-fg-3">{l}</div></div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
