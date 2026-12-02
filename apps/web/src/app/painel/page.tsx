'use client';
import { InstallCard } from '@/components/InstallApp';
import Link from 'next/link';
import useSWR from 'swr';
import {
  Activity, ArrowRight, ArrowUpRight, Download, KeyRound, LogIn, Monitor, MonitorPlay, MonitorSmartphone, Plus, ShieldCheck, Smartphone, Terminal, Tv, UserPlus, Users, WifiOff,
} from 'lucide-react';
import { fetcher } from '@/lib/api';
import { useDevices, useMe } from '@/lib/hooks';
import { actionLabel, timeAgo } from '@/lib/format';
import { Thumb } from '@/components/DeviceCard';
import { Button, Card, CardHeader, cn, Empty, IconTile, Progress, StatusDot } from '@/components/ui';

interface Dash {
  total: number; online: number; offline: number; offlineLong: number; byPlatform: Record<string, number>;
  sessions7d: number; activeSessions: number; deviceLimit: number;
  recent: { id: string; action: string; createdAt: string }[];
}

type Tone = 'brand' | 'ok' | 'warn' | 'cyan';
const TONE_TEXT: Record<Tone, string> = { brand: 'text-fg', ok: 'text-ok', warn: 'text-warn', cyan: 'text-fg' };
const TONE_GLOW: Record<Tone, string> = { brand: 'bg-brand', ok: 'bg-ok', warn: 'bg-warn', cyan: 'bg-cyan' };

function Stat({ label, value, sub, icon: I, tone = 'brand', href, progress }:
  { label: string; value: React.ReactNode; sub?: React.ReactNode; icon: React.ElementType; tone?: Tone; href?: string; progress?: number }) {
  const body = (
    <Card className="group relative h-full overflow-hidden p-5 transition duration-200 hover:-translate-y-0.5 hover:border-line-2">
      <div className={cn('pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-[.14] blur-2xl transition-opacity group-hover:opacity-25', TONE_GLOW[tone])} />
      <div className="flex items-start justify-between">
        <span className="text-[13px] font-medium text-fg-3">{label}</span>
        <IconTile tone={tone}><I className="h-[18px] w-[18px]" /></IconTile>
      </div>
      <div className={cn('mt-1 font-display text-[34px] font-semibold leading-none tracking-tight tabular-nums', TONE_TEXT[tone])}>{value}</div>
      {progress !== undefined && <Progress value={progress} tone={tone === 'ok' ? 'ok' : tone === 'warn' ? 'warn' : undefined} className="mt-4" />}
      {sub && <div className="mt-2.5 flex items-center gap-1 text-xs text-fg-3">{sub}{href && <ArrowUpRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />}</div>}
    </Card>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

/** Anel com a proporção online / offline recente / offline há +1h. */
function HealthRing({ data }: { data?: Dash }) {
  const total = data?.total ?? 0;
  const parts = data && total ? [
    { v: data.online, c: 'var(--color-ok)' },
    { v: Math.max(0, data.offline - data.offlineLong), c: 'var(--color-fg-3)' },
    { v: data.offlineLong, c: 'var(--color-warn)' },
  ] : [];
  const R = 52, C = 2 * Math.PI * R;
  let acc = 0;
  const pct = total ? Math.round(((data?.online ?? 0) / total) * 100) : 0;
  return (
    <div className="relative h-[136px] w-[136px] shrink-0">
      <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
        <circle cx="64" cy="64" r={R} fill="none" stroke="var(--color-surface-3)" strokeWidth="10" />
        {parts.map((p, i) => {
          const len = (p.v / total) * C;
          const el = p.v > 0 && (
            <circle key={i} cx="64" cy="64" r={R} fill="none" stroke={p.c} strokeWidth="10" strokeLinecap="butt"
              strokeDasharray={`${Math.max(0, len - 2)} ${C}`} strokeDashoffset={-acc} className="transition-all duration-700" />
          );
          acc += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display text-3xl font-semibold tabular-nums">{data ? `${pct}%` : '—'}</div>
          <div className="text-[11px] text-fg-3">online</div>
        </div>
      </div>
    </div>
  );
}

function activityIcon(a: string) {
  if (a.startsWith('remote.')) return { I: MonitorPlay, tone: 'cyan' as const };
  if (a.startsWith('device.cmd.')) return { I: Terminal, tone: 'brand' as const };
  if (a.startsWith('device.') || a.startsWith('pairing.')) return { I: MonitorSmartphone, tone: 'brand' as const };
  if (a.startsWith('auth.')) return { I: LogIn, tone: 'neutral' as const };
  if (a.startsWith('team.')) return { I: UserPlus, tone: 'ok' as const };
  return { I: ShieldCheck, tone: 'neutral' as const };
}

const TONE_DOT: Record<string, string> = {
  cyan: 'border-cyan/30 bg-cyan/10 text-cyan-300', brand: 'border-brand/30 bg-brand/10 text-brand-400',
  ok: 'border-ok/30 bg-ok/10 text-ok', neutral: 'border-line-2 bg-surface-2 text-fg-3',
};

function Onboarding() {
  const steps = [
    { icon: Download, title: 'Instale o app', desc: 'Baixe o NodeGate na TV, celular ou PC.', href: '/download', cta: 'Downloads' },
    { icon: KeyRound, title: 'Vincule com um código', desc: 'Digite no aparelho o código gerado aqui.', href: '/painel/aparelhos?novo=1', cta: 'Gerar código' },
    { icon: Users, title: 'Chame sua equipe', desc: 'Convide técnicos com permissões por grupo.', href: '/painel/equipe', cta: 'Convidar' },
  ];
  return (
    <Card className="relative mt-6 overflow-hidden">
      <div className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full bg-brand/20 blur-3xl" />
      <div className="relative p-6 sm:p-8">
        <div className="text-xs font-semibold uppercase tracking-[.14em] text-cyan-300/80">Primeiros passos</div>
        <h2 className="mt-1.5 font-display text-xl font-semibold">Conecte seu primeiro aparelho em menos de um minuto</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {steps.map((s, i) => (
            <Link key={s.title} href={s.href} className="group surface-inset rounded-2xl p-5 transition hover:border-brand/40">
              <div className="flex items-center justify-between">
                <IconTile><s.icon className="h-[18px] w-[18px]" /></IconTile>
                <span className="font-display text-sm font-semibold text-fg-3">0{i + 1}</span>
              </div>
              <div className="mt-4 font-medium">{s.title}</div>
              <p className="mt-1 text-sm text-fg-3">{s.desc}</p>
              <div className="mt-4 flex items-center gap-1 text-sm font-medium text-brand-400">{s.cta}<ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" /></div>
            </Link>
          ))}
        </div>
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { data: me } = useMe();
  const { data } = useSWR<Dash>('/api/dashboard', fetcher, { refreshInterval: 10000 });
  const { data: dev } = useDevices({ status: 'online' });
  const now = new Date();
  const hour = now.getHours();
  const greet = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const today = now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (c) => c.toUpperCase());
  const unlimited = (data?.deviceLimit ?? 0) >= 1000;
  const onlinePct = data?.total ? (data.online / data.total) * 100 : 0;

  return (
    <>
      <InstallCard className="mb-6 lg:hidden" />
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-fg-3">{today}</p>
          <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight tracking-tight sm:text-[32px]">
            {greet}, <span className="text-gradient">{me?.user.name.split(' ')[0] ?? '…'}</span>
          </h1>
          {data && data.total > 0 && (
            <p className="mt-1.5 flex items-center gap-2 text-sm text-fg-2">
              <StatusDot online={data.online > 0} />
              {data.online} de {data.total} aparelho{data.total === 1 ? '' : 's'} online
              {data.offlineLong > 0 && <span className="text-warn">· {data.offlineLong} precisa{data.offlineLong === 1 ? '' : 'm'} de atenção</span>}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" href="/painel/mural"><MonitorPlay className="h-4 w-4" />Mural de telas</Button>
          <Button href="/painel/aparelhos?novo=1"><Plus className="h-4 w-4" />Adicionar aparelho</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Aparelhos" value={data?.total ?? '—'} icon={MonitorSmartphone} href="/painel/aparelhos"
          progress={data && !unlimited ? (data.total / Math.max(1, data.deviceLimit)) * 100 : undefined}
          sub={data ? (unlimited ? 'sem limite no plano' : `de ${data.deviceLimit} no plano`) : ''} />
        <Stat label="Online agora" value={data?.online ?? '—'} icon={Activity} tone="ok" progress={data ? onlinePct : undefined}
          sub={data ? (data.total ? `${Math.round(onlinePct)}% da frota` : 'nenhum aparelho') : ''} href="/painel/aparelhos" />
        <Stat label="Offline há +1h" value={data?.offlineLong ?? '—'} icon={WifiOff} tone={data?.offlineLong ? 'warn' : 'brand'}
          sub={data ? (data.offlineLong ? 'precisam de atenção' : 'tudo em ordem') : ''} href="/painel/aparelhos" />
        <Stat label="Sessões · 7 dias" value={data?.sessions7d ?? '—'} icon={MonitorPlay} tone="cyan" href="/painel/sessoes"
          sub={data ? (data.activeSessions ? <span className="text-ok">{data.activeSessions} em andamento</span> : 'nenhuma ativa agora') : ''} />
      </div>

      {data && data.total === 0 ? <Onboarding /> : (
        <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
          <Card className="min-w-0">
            <CardHeader title="Online agora" desc="Clique em uma tela para acessar" icon={<Activity className="h-4 w-4" />}
              action={<Link href="/painel/aparelhos" className="flex shrink-0 items-center gap-1 text-sm font-medium text-brand-400 transition hover:text-cyan-300">Ver todos<ArrowRight className="h-3.5 w-3.5" /></Link>} />
            {dev && dev.devices.length === 0 ? (
              <Empty icon={<WifiOff className="h-7 w-7" />} title="Nenhum aparelho online" desc="Quando seus aparelhos conectarem, eles aparecem aqui." />
            ) : (
              <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
                {!dev && Array.from({ length: 3 }).map((_, i) => <div key={i} className="skeleton aspect-[16/11] rounded-xl" />)}
                {(dev?.devices ?? []).slice(0, 9).map((d) => (
                  <Link key={d.id} href={`/painel/aparelhos/${d.id}/remoto`}
                    className="group overflow-hidden rounded-xl border border-line bg-bg-2 transition duration-200 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-[0_16px_40px_-18px_rgba(10,92,255,.6)]">
                    <div className="relative aspect-video">
                      <Thumb d={d} className="h-full w-full" />
                      <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-black/55 px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-ok backdrop-blur">
                        <StatusDot online className="h-1.5 w-1.5" />Ao vivo
                      </div>
                      <div className="absolute inset-0 grid place-items-center bg-black/0 transition group-hover:bg-black/45">
                        <span className="flex translate-y-1 items-center gap-1.5 rounded-full bg-gradient-brand px-3.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-xl transition group-hover:translate-y-0 group-hover:opacity-100">
                          <MonitorPlay className="h-3.5 w-3.5" />Acessar
                        </span>
                      </div>
                    </div>
                    <div className="px-3 py-2.5">
                      <div className="truncate text-sm font-medium">{d.name}</div>
                      <div className="truncate text-[11px] text-fg-3">{d.model ?? d.osVersion ?? '—'}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader title="Saúde da frota" icon={<ShieldCheck className="h-4 w-4" />} />
              <div className="flex items-center gap-6 p-5">
                <HealthRing data={data} />
                <div className="min-w-0 flex-1 space-y-2.5 text-sm">
                  {[
                    ['Online', data?.online, 'bg-ok'],
                    ['Offline recente', data ? data.offline - data.offlineLong : undefined, 'bg-fg-3'],
                    ['Offline há +1h', data?.offlineLong, 'bg-warn'],
                  ].map(([l, v, c]) => (
                    <div key={l as string} className="flex items-center gap-2">
                      <span className={cn('h-2 w-2 rounded-full', c as string)} />
                      <span className="flex-1 text-fg-2">{l as string}</span>
                      <span className="font-medium tabular-nums">{(v as number | undefined) ?? '—'}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-3 border-t border-line/70 p-5">
                {([['ANDROID_TV', 'Android TV', Tv], ['ANDROID', 'Android', Smartphone], ['WINDOWS', 'Windows', Monitor]] as const).map(([k, l, Icon]) => {
                  const n = data?.byPlatform[k] ?? 0;
                  return (
                    <div key={k}>
                      <div className="mb-1.5 flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2 text-fg-2"><Icon className="h-4 w-4 text-fg-3" />{l}</span>
                        <span className="font-medium tabular-nums">{n}</span>
                      </div>
                      <Progress value={data?.total ? (n / data.total) * 100 : 0} />
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card>
              <CardHeader title="Atividade recente" action={<Link href="/painel/auditoria" className="text-sm font-medium text-brand-400 transition hover:text-cyan-300">Ver tudo</Link>} />
              <div className="px-5 py-3">
                {!data && Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton my-3 h-8 rounded-lg" />)}
                {data?.recent.map((r, i) => {
                  const { I, tone } = activityIcon(r.action);
                  return (
                    <div key={r.id} className="relative flex items-center gap-3 py-2.5 text-sm">
                      {i < data.recent.length - 1 && <span className="absolute left-[15px] top-10 h-[calc(100%-28px)] w-px bg-line" />}
                      <span className={cn('grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full border', TONE_DOT[tone])}><I className="h-3.5 w-3.5" /></span>
                      <span className="min-w-0 flex-1 truncate text-fg-2">{actionLabel(r.action)}</span>
                      <span className="shrink-0 text-xs text-fg-3">{timeAgo(r.createdAt)}</span>
                    </div>
                  );
                })}
                {data && !data.recent.length && <div className="py-6 text-center text-sm text-fg-3">Sem atividade ainda</div>}
              </div>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
