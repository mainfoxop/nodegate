'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { CalendarClock, Check, CreditCard, ExternalLink, FileText, Loader2, MonitorSmartphone, Receipt, Users, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { api, fetcher } from '@/lib/api';
import { PLANS } from '@/lib/plans';
import { Badge, Button, Card, cn, PageHeader } from '@/components/ui';

type Billing = {
  enabled: boolean; plan: string; status: string | null; trialEndsAt: string | null; hasSubscription: boolean;
  limits: { devices: number; seats: number; connections: number };
  usage: { devices: number; seats: number; connections: number };
};
type SubInfo = {
  subscription: null | {
    id: string; status: string; cancelAtPeriodEnd: boolean; cancelAt: number | null;
    amount: number; currency: string; interval: 'month' | 'year';
    periodStart: number | null; periodEnd: number | null; startedAt: number;
    next: { amount: number; date: number | null } | null;
    paymentMethod: { type: string; brand: string | null; last4: string | null; exp: string | null } | null;
  };
  invoices: { id: string; number: string | null; date: number; total: number; paid: number; status: string; url: string | null; pdf: string | null }[];
};

const PLAN_NAME: Record<string, string> = { trial: 'Teste grátis', solo: 'Solo', team: 'Team', pro: 'Pro', canceled: 'Sem assinatura' };
const SUB_STATUS: Record<string, [string, 'ok' | 'warn' | 'err' | 'neutral']> = {
  active: ['Ativa', 'ok'], trialing: ['Em teste', 'ok'], past_due: ['Pagamento pendente', 'warn'], incomplete: ['Aguardando pagamento', 'warn'],
  unpaid: ['Não paga', 'err'], canceled: ['Cancelada', 'err'], incomplete_expired: ['Expirada', 'err'], paused: ['Pausada', 'neutral'],
};
const INV_STATUS: Record<string, [string, 'ok' | 'warn' | 'err' | 'neutral']> = {
  paid: ['Paga', 'ok'], open: ['Em aberto', 'warn'], void: ['Anulada', 'neutral'], uncollectible: ['Não cobrável', 'err'],
};
const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const day = (ts: number | null | undefined) => (ts ? new Date(ts * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const BRAND: Record<string, string> = { visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex', elo: 'Elo', hipercard: 'Hipercard', diners: 'Diners' };

function Meter({ icon: Icon, label, used, limit, strong }: { icon: React.ElementType; label: string; used: number; limit: number; strong?: boolean }) {
  const unlimited = limit >= 1000;
  const pct = unlimited ? 0 : Math.min(100, limit > 0 ? (used / limit) * 100 : 100);
  return (
    <Card className={cn('p-5', strong && 'border-brand/40')}>
      <div className="flex items-center gap-2 text-sm text-fg-2"><Icon className={cn('h-4 w-4', strong ? 'text-cyan-300' : 'text-fg-3')} />{label}</div>
      <div className="mt-2 font-display text-3xl font-bold">{used}<span className="text-lg font-medium text-fg-3"> / {unlimited ? '∞' : limit}</span></div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3">
        <div className={cn('h-full rounded-full transition-all', pct >= 100 ? 'bg-err' : pct >= 80 ? 'bg-warn' : 'bg-gradient-brand')} style={{ width: `${unlimited ? 4 : pct}%` }} />
      </div>
    </Card>
  );
}

function Field({ icon: Icon, label, children }: { icon: React.ElementType; label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-fg-3"><Icon className="h-3.5 w-3.5" />{label}</div>
      <div className="mt-1.5 text-sm text-fg">{children}</div>
    </div>
  );
}

function PlanInner() {
  const params = useSearchParams();
  const router = useRouter();
  const justPaid = !!params.get('assinado');
  const [confirming, setConfirming] = useState(justPaid);
  const { data, mutate } = useSWR<Billing>('/api/billing', fetcher, { refreshInterval: confirming ? 2000 : 15000 });
  const { data: sub, mutate: mutateSub } = useSWR<SubInfo>(data?.enabled ? '/api/billing/subscription' : null, fetcher, { refreshInterval: 60000 });
  const [interval, setIntervalKind] = useState<'month' | 'year'>('month');
  const [busy, setBusy] = useState<string | null>(null);
  const started = useRef(Date.now());

  // Depois do checkout: espera o Stripe confirmar (webhook) antes de comemorar.
  useEffect(() => {
    if (!confirming || !data) return;
    if (data.hasSubscription) {
      setConfirming(false);
      toast.success(`Pagamento confirmado! Plano ${PLAN_NAME[data.plan] ?? data.plan} ativo.`);
      mutateSub();
      router.replace('/painel/plano');
    } else if (Date.now() - started.current > 90_000) {
      setConfirming(false);
      toast.info('Seu pagamento está sendo processado. Boletos podem levar até 3 dias úteis para compensar.');
      router.replace('/painel/plano');
    }
  }, [confirming, data, mutateSub, router]);

  const trialDays = data?.trialEndsAt ? Math.ceil((new Date(data.trialEndsAt).getTime() - Date.now()) / 86400_000) : null;
  const desc = !data ? '' : data.plan === 'trial'
    ? (trialDays !== null && trialDays > 0 ? `Teste grátis · ${trialDays} dia(s) restantes` : 'Seu teste grátis terminou — escolha um plano para continuar acessando')
    : data.plan === 'canceled' ? 'Sem assinatura ativa — escolha um plano para voltar a acessar'
    : `Plano ${PLAN_NAME[data.plan] ?? data.plan}`;

  async function go(path: string, body?: unknown, key = path) {
    setBusy(key);
    try {
      const r = await api<{ url: string }>(path, { method: 'POST', body: body ?? {} });
      window.location.href = r.url;
    } catch (e) { toast.error((e as Error).message); setBusy(null); }
  }

  const s = sub?.subscription;
  const status = s ? SUB_STATUS[s.status] ?? [s.status, 'neutral'] : null;

  return (
    <>
      <PageHeader title="Plano e cobrança" desc={desc}
        actions={data?.hasSubscription && (
          <Button variant="outline" onClick={() => go('/api/billing/portal')} loading={busy === '/api/billing/portal'}>
            <CreditCard className="h-4 w-4" />Gerenciar assinatura<ExternalLink className="h-3.5 w-3.5" />
          </Button>
        )} />

      {confirming && (
        <Card className="mb-6 flex items-center gap-3 border-brand/40 bg-brand/10 p-5 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-cyan-300" />
          <div><div className="font-medium text-fg">Confirmando seu pagamento…</div><div className="text-fg-3">Assim que o Stripe confirmar, seu plano é ativado aqui automaticamente.</div></div>
        </Card>
      )}

      {/* Assinatura atual */}
      {s && (
        <Card className="mb-6 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-2/40 px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="font-display text-lg font-semibold">Plano {PLAN_NAME[data?.plan ?? ''] ?? data?.plan}</div>
              {status && <Badge tone={status[1]}>{status[0]}</Badge>}
              {s.cancelAtPeriodEnd && <Badge tone="warn">Cancela em {day(s.cancelAt ?? s.periodEnd)}</Badge>}
            </div>
            <div className="font-display text-xl font-bold">{brl(s.amount)}<span className="text-sm font-medium text-fg-3">/{s.interval === 'year' ? 'ano' : 'mês'}</span></div>
          </div>
          <div className="grid gap-6 p-6 sm:grid-cols-2 lg:grid-cols-4">
            <Field icon={CalendarClock} label={s.cancelAtPeriodEnd ? 'Acesso até' : 'Próxima cobrança'}>
              {s.cancelAtPeriodEnd ? day(s.periodEnd) : <>{day(s.next?.date ?? s.periodEnd)}{s.next && <span className="text-fg-3"> · {brl(s.next.amount)}</span>}</>}
            </Field>
            <Field icon={Receipt} label="Período atual">{day(s.periodStart)} – {day(s.periodEnd)}</Field>
            <Field icon={CreditCard} label="Forma de pagamento">
              {!s.paymentMethod ? <span className="text-fg-3">—</span>
                : s.paymentMethod.type === 'card' ? <>{BRAND[s.paymentMethod.brand ?? ''] ?? s.paymentMethod.brand} •••• {s.paymentMethod.last4}<span className="text-fg-3"> · vence {s.paymentMethod.exp}</span></>
                : s.paymentMethod.type === 'boleto' ? 'Boleto' : s.paymentMethod.type}
            </Field>
            <Field icon={Check} label="Assinante desde">{day(s.startedAt)}</Field>
          </div>
        </Card>
      )}

      {/* Uso atual dos três limites do plano */}
      <div className="grid gap-4 sm:grid-cols-3">
        {data ? <>
          <Meter icon={Zap} label="Acessos simultâneos agora" used={data.usage.connections} limit={data.limits.connections} strong />
          <Meter icon={Users} label="Usuários" used={data.usage.seats} limit={data.limits.seats} />
          <Meter icon={MonitorSmartphone} label="Telas cadastradas" used={data.usage.devices} limit={data.limits.devices} />
        </> : [0, 1, 2].map((i) => <div key={i} className="skeleton h-[124px] rounded-2xl" />)}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold">{data?.hasSubscription ? 'Trocar de plano' : 'Escolha seu plano'}</h2>
          {data?.hasSubscription && <p className="mt-0.5 text-xs text-fg-3">Ao trocar, a diferença proporcional aos dias já usados entra na sua próxima fatura.</p>}
        </div>
        <div className="inline-flex rounded-xl border border-line-2 bg-bg-2 p-1">
          {(['month', 'year'] as const).map((v) => (
            <button key={v} onClick={() => setIntervalKind(v)}
              className={cn('rounded-lg px-4 py-1.5 text-sm font-medium transition', interval === v ? 'bg-gradient-brand text-white' : 'text-fg-2 hover:text-fg')}>
              {v === 'month' ? 'Mensal' : <span className="flex items-center gap-1.5">Anual <span className="rounded-full bg-ok/20 px-1.5 text-[10px] font-bold text-ok">−20%</span></span>}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        {PLANS.map((p) => {
          const current = data?.plan === p.id && (!s || s.interval === interval);
          const price = interval === 'year' ? p.annual : p.price;
          return (
            <Card key={p.id} className={cn('relative flex flex-col p-6', p.highlight && 'border-brand shadow-[0_20px_60px_-25px_rgba(10,92,255,.7)]', current && 'ring-2 ring-ok/50')}>
              {current ? <Badge tone="ok" className="absolute right-5 top-5">Plano atual</Badge> : p.highlight && <Badge tone="brand" className="absolute right-5 top-5">Mais escolhido</Badge>}
              <h3 className="font-display text-lg font-semibold">{p.name}</h3>
              <p className="mt-0.5 text-xs text-fg-3">{p.tagline}</p>
              <div className="mt-3 flex items-baseline gap-1"><span className="font-display text-4xl font-bold">R$ {price}</span><span className="text-sm text-fg-3">/mês</span></div>
              <div className="h-4 text-[11px] text-cyan-300">{interval === 'year' ? `R$ ${price * 12} cobrados por ano` : ''}</div>
              <div className="mt-4 grid grid-cols-3 overflow-hidden rounded-xl border border-line-2 text-center">
                <div className="bg-brand/10 py-2"><div className="font-display text-xl font-bold text-cyan-300">{p.connections}</div><div className="text-[10px] text-fg-2">acessos</div></div>
                <div className="border-x border-line-2 py-2"><div className="font-display text-xl font-bold">{p.seats}</div><div className="text-[10px] text-fg-3">usuários</div></div>
                <div className="py-2"><div className="font-display text-xl font-bold">{p.devices}</div><div className="text-[10px] text-fg-3">telas</div></div>
              </div>
              <ul className="mt-5 flex-1 space-y-2.5 text-sm text-fg-2">
                {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />{f}</li>)}
              </ul>
              <Button className="mt-6 w-full justify-center" variant={p.highlight ? 'primary' : 'outline'}
                disabled={current || !data?.enabled || confirming} loading={busy === p.id}
                onClick={() => go('/api/billing/checkout', { plan: p.id, interval }, p.id)}>
                {current ? 'Plano atual' : data?.hasSubscription ? 'Trocar para este plano' : 'Assinar'}
              </Button>
            </Card>
          );
        })}
      </div>

      {/* Faturas */}
      {sub && sub.invoices.length > 0 && (
        <Card className="mt-8 overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-6 py-4"><FileText className="h-4 w-4 text-fg-3" /><h2 className="font-display font-semibold">Faturas</h2></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-fg-3">
                <tr className="border-b border-line"><th className="px-6 py-3 font-medium">Data</th><th className="px-6 py-3 font-medium">Número</th><th className="px-6 py-3 font-medium">Valor</th><th className="px-6 py-3 font-medium">Status</th><th className="px-6 py-3" /></tr>
              </thead>
              <tbody>
                {sub.invoices.map((i) => {
                  const st = INV_STATUS[i.status] ?? [i.status, 'neutral'];
                  return (
                    <tr key={i.id} className="border-b border-line/60 last:border-0">
                      <td className="whitespace-nowrap px-6 py-3">{day(i.date)}</td>
                      <td className="whitespace-nowrap px-6 py-3 font-mono text-xs text-fg-2">{i.number ?? '—'}</td>
                      <td className="whitespace-nowrap px-6 py-3 font-medium">{brl(i.total)}</td>
                      <td className="px-6 py-3"><Badge tone={st[1]}>{st[0]}</Badge></td>
                      <td className="whitespace-nowrap px-6 py-3 text-right">
                        {i.url && <a href={i.url} target="_blank" rel="noreferrer" className="text-brand-400 hover:underline">{i.status === 'open' ? 'Pagar' : 'Ver'}</a>}
                        {i.pdf && <a href={i.pdf} target="_blank" rel="noreferrer" className="ml-4 text-fg-3 hover:text-fg">PDF</a>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card className="mt-6 flex items-center gap-4 p-5 text-sm text-fg-2">
        <CreditCard className="h-5 w-5 shrink-0 text-fg-3" />
        {data && !data.enabled
          ? 'A cobrança online está sendo ativada. Fale com o suporte para contratar agora.'
          : 'Pagamento seguro pelo Stripe. Troque de plano, atualize o cartão ou cancele quando quiser em "Gerenciar assinatura". Precisa de mais acessos simultâneos, usuários ou telas? Fale com a gente.'}
      </Card>
    </>
  );
}

export default function PlanPage() {
  return <Suspense><PlanInner /></Suspense>;
}
