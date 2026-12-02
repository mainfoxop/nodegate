'use client';
import Link from 'next/link';
import { AlertTriangle, ArrowUpRight, CreditCard, ExternalLink, Percent, Receipt, Sparkles, TrendingUp, Users, Wallet } from 'lucide-react';
import { SUB_STATUS_LABEL, useBilling } from '@/lib/admin';
import { brl, dateTime, num, PLAN_LABEL } from '@/lib/format';
import { Badge, Card, CardHeader, Empty, PageHeader } from '@/components/ui';
import { PlanBadge, Stat, Th } from '@/components/admin/common';
import { BarList } from '@/components/admin/charts';

const INVOICE_TONE: Record<string, 'ok' | 'warn' | 'err' | 'neutral'> = { paid: 'ok', open: 'warn', uncollectible: 'err', void: 'neutral' };
const INVOICE_LABEL: Record<string, string> = { paid: 'Paga', open: 'Em aberto', uncollectible: 'Incobrável', void: 'Anulada' };

export default function RevenuePage() {
  const { data } = useBilling();
  const conv = data && data.trials.ended30d ? Math.round((data.trials.converted30d / data.trials.ended30d) * 100) : null;
  const plans = ['solo', 'team', 'pro'];

  return (
    <>
      <PageHeader eyebrow="Negócio" title="Receita" desc="Assinaturas, planos e cobrança em toda a plataforma"
        actions={data?.stripeUrl && <a href={data.stripeUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-2 bg-surface/60 px-4 text-sm font-medium transition hover:bg-surface-2"><CreditCard className="h-4 w-4" />Abrir Stripe<ExternalLink className="h-3.5 w-3.5 text-fg-3" /></a>} />

      {data && !data.enabled && (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-warn/30 bg-warn/10 p-4 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" /><div><b className="text-warn">Cobrança online desligada.</b> Defina STRIPE_SECRET_KEY no servidor. Os números abaixo vêm só do banco de dados.</div></div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="MRR estimado" value={data ? brl(data.mrr) : '—'} icon={Wallet} tone="ok" sub={data ? `${brl(data.arr)} ao ano · planos anuais contados pelo mensal` : ''} />
        <Stat label="Assinantes" value={data ? num(data.paying) : '—'} icon={Users} sub={data ? `${data.canceled} cancelado${data.canceled === 1 ? '' : 's'}` : ''} href="/admin/empresas?status=active" />
        <Stat label="Conversão do teste · 30 d" value={conv !== null ? `${conv}%` : data ? '—' : '—'} icon={Percent} tone="cyan" sub={data ? `${data.trials.converted30d} de ${data.trials.ended30d} testes encerrados viraram assinatura` : ''} />
        <Stat label="Em teste agora" value={data ? num(data.trials.active) : '—'} icon={Sparkles} tone="warn" sub="oportunidades de venda" href="/admin/empresas?status=trial" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Receita por plano" desc="Quantas empresas e quanto cada plano rende por mês" icon={<TrendingUp className="h-4 w-4" />} />
            <div className="grid gap-6 p-5 md:grid-cols-2">
              <BarList items={plans.map((p) => ({ label: PLAN_LABEL[p], value: data?.byPlan[p]?.mrr ?? 0, hint: data ? `${data.byPlan[p]?.n ?? 0} empresa${(data.byPlan[p]?.n ?? 0) === 1 ? '' : 's'}` : '' }))} format={brl} />
              <div className="space-y-2">
                {data && plans.map((p) => {
                  const pl = data.plans[p];
                  return (
                    <div key={p} className="flex items-center justify-between rounded-xl border border-line bg-bg-2/50 px-4 py-2.5 text-sm">
                      <span className="flex items-center gap-2"><PlanBadge plan={p} /><span className="text-fg-3">{pl.limits.devices} telas · {pl.limits.seats} usuários · {pl.limits.connections} acessos</span></span>
                      <span className="tabular-nums">{brl(pl.price.month)}<span className="text-fg-3">/mês</span></span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title="Faturas recentes" desc="Últimas 20 faturas emitidas no Stripe" icon={<Receipt className="h-4 w-4" />} action={data && data.failedInvoices > 0 && <Badge tone="err">{data.failedInvoices} com falha</Badge>} />
            {data && !data.invoices.length ? <Empty icon={<Receipt className="h-7 w-7" />} title="Nenhuma fatura" desc={data.enabled ? 'Ainda não houve cobranças.' : 'Ligue o Stripe para ver as faturas.'} /> : (
              <div className="overflow-x-auto"><table className="data-table w-full text-sm">
                <thead className="border-b border-line bg-bg-2/50"><tr><Th className="pl-5">Fatura</Th><Th>Empresa</Th><Th>Data</Th><Th>Status</Th><Th className="text-right">Valor</Th><Th /></tr></thead>
                <tbody className="divide-y divide-line/70">
                  {data?.invoices.map((i) => (
                    <tr key={i.id}>
                      <td className="whitespace-nowrap px-4 py-2.5 pl-5 font-mono text-xs">{i.number ?? i.id}</td>
                      <td className="px-4 py-2.5">{i.org ? <Link href={`/admin/empresas/${i.org.id}`} className="hover:text-brand-400">{i.org.name}</Link> : <span className="text-fg-3">—</span>}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-fg-2">{dateTime(new Date(i.date * 1000))}</td>
                      <td className="px-4 py-2.5"><Badge tone={INVOICE_TONE[i.status ?? ''] ?? 'neutral'}>{INVOICE_LABEL[i.status ?? ''] ?? i.status}</Badge></td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{brl(i.total)}</td>
                      <td className="px-3 py-2.5 text-right">{i.url && <a href={i.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-400 hover:text-cyan-300">Abrir<ArrowUpRight className="h-3 w-3" /></a>}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Situação das contas" icon={<Users className="h-4 w-4" />} />
            <div className="p-5">
              {data ? <BarList items={Object.entries(data.byStatus).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({
                label: SUB_STATUS_LABEL[k] ?? k, value: v,
                tone: k === 'active' ? 'ok' : k === 'past_due' || k === 'trial_expired' ? 'warn' : k === 'trial' ? 'cyan' : ['canceled', 'unpaid', 'none'].includes(k) ? 'neutral' : 'brand',
              }))} /> : <div className="skeleton h-32 rounded-xl" />}
            </div>
          </Card>

          {data && data.pastDue.length > 0 && (
            <Card className="border-warn/30">
              <CardHeader title="Pagamento atrasado" desc="O Stripe tenta de novo sozinho; vale avisar o cliente" icon={<AlertTriangle className="h-4 w-4" />} />
              <div className="divide-y divide-line/70">
                {data.pastDue.map((o) => <Link key={o.id} href={`/admin/empresas/${o.id}`} className="flex items-center justify-between px-5 py-2.5 text-sm hover:bg-surface-2/40"><span className="truncate">{o.name}</span><PlanBadge plan={o.plan} /></Link>)}
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <CardHeader title="Assinaturas" desc="Empresas com assinatura no Stripe" icon={<CreditCard className="h-4 w-4" />} />
            <div className="max-h-[420px] divide-y divide-line/70 overflow-y-auto">
              {data?.subscriptions.map((s) => (
                <Link key={s.id} href={`/admin/empresas/${s.id}`} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-surface-2/40">
                  <div className="min-w-0 flex-1"><div className="truncate font-medium">{s.name}</div><div className="text-xs text-fg-3">{s.devices} aparelho{s.devices === 1 ? '' : 's'} · desde {dateTime(s.createdAt).split(',')[0]}</div></div>
                  <PlanBadge plan={s.plan} />
                  <Badge tone={s.status === 'active' ? 'ok' : s.status === 'past_due' ? 'warn' : 'neutral'}>{SUB_STATUS_LABEL[s.status ?? ''] ?? s.status ?? '—'}</Badge>
                </Link>
              ))}
              {data && !data.subscriptions.length && <div className="py-8 text-center text-sm text-fg-3">Nenhuma assinatura ainda</div>}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
