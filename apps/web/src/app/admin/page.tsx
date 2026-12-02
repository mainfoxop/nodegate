'use client';
import Link from 'next/link';
import {
  Activity, AlertTriangle, ArrowRight, Building2, CreditCard, Monitor, MonitorPlay, MonitorSmartphone, Radio, Smartphone, Sparkles, Tv, UserPlus, Users, Wallet,
} from 'lucide-react';
import { useOverview } from '@/lib/admin';
import { actionLabel, brl, num, PLAN_LABEL, timeAgo } from '@/lib/format';
import { Badge, Card, CardHeader, cn, StatusDot } from '@/components/ui';
import { Stat, relTime } from '@/components/admin/common';
import { BarList, Columns, Sparkline } from '@/components/admin/charts';

const sum = (d?: { n: number }[]) => (d ?? []).reduce((a, b) => a + b.n, 0);

export default function AdminHome() {
  const { data } = useOverview();
  const t = data?.totals;
  const onlinePct = t?.devices ? (t.online / t.devices) * 100 : 0;
  const now = new Date();
  const today = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase());

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-fg-3">{today}</p>
          <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">Visão geral da <span className="text-gradient">plataforma</span></h1>
          {data && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-2">
              <span className="flex items-center gap-2"><StatusDot online={data.relay.ok} />Relay {data.relay.ok ? 'no ar' : 'fora do ar'}</span>
              <span>· {num(t!.online)} aparelhos conectados</span>
              {t!.sessionsActive > 0 && <span className="text-ok">· {t!.sessionsActive} sessões ativas agora</span>}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/sessoes" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line-2 bg-surface/60 px-4 text-sm font-medium transition hover:bg-surface-2"><Activity className="h-4 w-4" />Ao vivo</Link>
          <Link href="/admin/empresas" className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-brand px-4 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,.22)] transition hover:brightness-110"><Building2 className="h-4 w-4" />Empresas</Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Empresas" value={t ? num(t.orgs) : '—'} icon={Building2} href="/admin/empresas"
          sub={t ? <><span className="text-ok">+{t.orgs7d}</span>&nbsp;nos últimos 7 dias · {t.orgs30d} em 30</> : ''} />
        <Stat label="Receita mensal (MRR)" value={t ? brl(t.mrr) : '—'} icon={Wallet} tone="ok" href="/admin/receita"
          sub={t ? `${t.paying} assinante${t.paying === 1 ? '' : 's'} · ${brl(t.mrr * 12)} ao ano` : ''} />
        <Stat label="Aparelhos online" value={t ? num(t.online) : '—'} icon={MonitorSmartphone} tone="cyan" href="/admin/aparelhos?status=online" progress={t ? onlinePct : undefined}
          sub={t ? `${Math.round(onlinePct)}% de ${num(t.devices)} cadastrados` : ''} />
        <Stat label="Sessões · 24 h" value={t ? num(t.sessions24h) : '—'} icon={MonitorPlay} tone={t?.sessionsActive ? 'ok' : 'brand'} href="/admin/sessoes"
          sub={t ? (t.sessionsActive ? <span className="text-ok">{t.sessionsActive} em andamento</span> : `${num(t.sessions7d)} nos últimos 7 dias`) : ''} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader title="Cadastros por dia" desc={data ? `${sum(data.series.signups)} empresas em 30 dias` : ' '} icon={<UserPlus className="h-4 w-4" />} />
          <div className="p-5">{data ? <Columns data={data.series.signups} tone="brand" label="Cadastros por dia" /> : <div className="skeleton h-[140px] rounded-xl" />}</div>
        </Card>
        <Card>
          <CardHeader title="Aparelhos vinculados" desc={data ? `${sum(data.series.pairings)} em 30 dias` : ' '} icon={<MonitorSmartphone className="h-4 w-4" />} />
          <div className="p-5">{data ? <Columns data={data.series.pairings} tone="cyan" label="Aparelhos vinculados por dia" /> : <div className="skeleton h-[140px] rounded-xl" />}</div>
        </Card>
        <Card>
          <CardHeader title="Sessões remotas" desc={data ? `${sum(data.series.sessions)} em 30 dias` : ' '} icon={<MonitorPlay className="h-4 w-4" />} />
          <div className="p-5">{data ? <Columns data={data.series.sessions} tone="ok" label="Sessões remotas por dia" /> : <div className="skeleton h-[140px] rounded-xl" />}</div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader title="Empresas por plano" icon={<CreditCard className="h-4 w-4" />} action={<Link href="/admin/receita" className="text-sm font-medium text-brand-400 hover:text-cyan-300">Receita</Link>} />
              <div className="p-5">
                {data ? <BarList items={['trial', 'solo', 'team', 'pro', 'canceled', 'custom'].filter((p) => data.byPlan[p]).map((p) => ({
                  label: PLAN_LABEL[p] ?? p, value: data.byPlan[p] ?? 0,
                  tone: p === 'canceled' ? 'neutral' : p === 'trial' ? 'warn' : 'brand',
                  hint: p === 'trial' && t ? `${t.trialsActive} ativos · ${t.trialsExpired} vencidos` : undefined,
                }))} /> : <div className="skeleton h-32 rounded-xl" />}
              </div>
            </Card>
            <Card>
              <CardHeader title="Frota por plataforma" icon={<Tv className="h-4 w-4" />} action={<Link href="/admin/aparelhos" className="text-sm font-medium text-brand-400 hover:text-cyan-300">Aparelhos</Link>} />
              <div className="p-5">
                {data ? <BarList items={([['ANDROID_TV', 'Android TV', Tv], ['ANDROID', 'Android', Smartphone], ['WINDOWS', 'Windows', Monitor]] as const).map(([k, l, I]) => ({
                  label: <><I className="h-4 w-4 text-fg-3" />{l}</>, value: data.byPlatform[k] ?? 0, tone: 'cyan',
                }))} /> : <div className="skeleton h-32 rounded-xl" />}
                {data && data.agentVersions.length > 0 && (
                  <div className="mt-5 border-t border-line/70 pt-4">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-3">Versões do agente</div>
                    <div className="flex flex-wrap gap-1.5">
                      {data.agentVersions.map((v) => <Badge key={v.version} tone="neutral"><span className="font-mono">{v.version}</span><span className="text-fg-3">·</span>{v.n}</Badge>)}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader title="Atividade recente" desc="Últimos eventos em todas as empresas" icon={<Activity className="h-4 w-4" />}
              action={<Link href="/admin/auditoria" className="flex items-center gap-1 text-sm font-medium text-brand-400 hover:text-cyan-300">Ver tudo<ArrowRight className="h-3.5 w-3.5" /></Link>} />
            <div className="divide-y divide-line/70">
              {!data && Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton m-3 h-9 rounded-lg" />)}
              {data?.recent.map((r) => (
                <div key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                  <Link href={`/admin/empresas/${r.org.id}`} className="w-40 shrink-0 truncate font-medium hover:text-brand-400">{r.org.name}</Link>
                  <span className="min-w-0 flex-1 truncate text-fg-2">{r.userName && <b className="font-medium text-fg">{r.userName} </b>}{actionLabel(r.action)}</span>
                  <span className="shrink-0 text-xs text-fg-3">{timeAgo(r.createdAt)}</span>
                </div>
              ))}
              {data && !data.recent.length && <div className="py-8 text-center text-sm text-fg-3">Sem atividade ainda</div>}
            </div>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card className="relative overflow-hidden">
            <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-warn/25 blur-2xl" />
            <CardHeader title="Precisam de atenção" icon={<AlertTriangle className="h-4 w-4" />} />
            <div className="p-5">
              {data && !data.trialsExpiring.length && !data.pastDue.length && !(!data.relay.ok) && (
                <div className="flex items-center gap-2 text-sm text-ok"><Sparkles className="h-4 w-4" />Tudo em ordem por aqui</div>
              )}
              {data && !data.relay.ok && (
                <div className="mb-3 flex items-start gap-2 rounded-xl border border-err/30 bg-err/10 p-3 text-sm text-err"><Radio className="mt-0.5 h-4 w-4 shrink-0" />Relay inacessível: acessos remotos não vão funcionar. <Link href="/admin/sistema" className="underline">Ver sistema</Link></div>
              )}
              {data && data.pastDue.length > 0 && (
                <div className="mb-4">
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-warn">Pagamento atrasado</div>
                  {data.pastDue.map((o) => <Link key={o.id} href={`/admin/empresas/${o.id}`} className="flex items-center justify-between py-1.5 text-sm hover:text-brand-400"><span className="truncate">{o.name}</span><Badge tone="warn">{PLAN_LABEL[o.plan] ?? o.plan}</Badge></Link>)}
                </div>
              )}
              {data && data.trialsExpiring.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-fg-3">Teste acabando (3 dias)</div>
                  {data.trialsExpiring.map((o) => <Link key={o.id} href={`/admin/empresas/${o.id}`} className="flex items-center justify-between py-1.5 text-sm hover:text-brand-400"><span className="truncate">{o.name}</span><span className="shrink-0 text-xs text-fg-3">{relTime(o.trialEndsAt)}</span></Link>)}
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Relay de mídia" icon={<Radio className="h-4 w-4" />} action={<Badge tone={data?.relay.ok ? 'ok' : 'err'}>{data ? (data.relay.ok ? 'Online' : 'Offline') : '…'}</Badge>} />
            <div className="grid grid-cols-3 divide-x divide-line/70 p-2 text-center">
              {[['Salas', data?.relay.rooms], ['Assistindo', data?.relay.viewers], ['Tráfego', data ? `${data.relay.mbTotal} MB` : undefined]].map(([l, v]) => (
                <div key={l as string} className="px-2 py-3">
                  <div className="font-display text-xl font-semibold tabular-nums">{(v as React.ReactNode) ?? '—'}</div>
                  <div className="text-[11px] text-fg-3">{l as string}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Pessoas" icon={<Users className="h-4 w-4" />} action={<Link href="/admin/usuarios" className="text-sm font-medium text-brand-400 hover:text-cyan-300">Usuários</Link>} />
            <div className="p-5">
              <div className="flex items-end justify-between">
                <div><div className="font-display text-3xl font-semibold tabular-nums">{t ? num(t.users) : '—'}</div><div className="text-xs text-fg-3">contas de usuário</div></div>
                <div className="text-right"><div className={cn('font-display text-xl font-semibold tabular-nums', t?.trialsActive ? 'text-warn' : '')}>{t ? t.trialsActive : '—'}</div><div className="text-xs text-fg-3">em teste grátis</div></div>
              </div>
              {data && <Sparkline data={data.series.signups} tone="warn" className="mt-4" label="Cadastros" />}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
