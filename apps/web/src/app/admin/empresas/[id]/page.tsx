'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowLeft, Building2, CalendarPlus, CreditCard, ExternalLink, History, KeyRound, LogIn, MonitorSmartphone, Save, ShieldCheck, Trash2, Users,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useOrg } from '@/lib/admin';
import { actionLabel, brl, dateTime, duration, num, PLAN_LABEL, ROLE_LABEL, timeAgo } from '@/lib/format';
import { PlatformIcon } from '@/components/DeviceCard';
import { Avatar, Badge, Button, Card, CardHeader, Input, Kv, Select, StatusDot } from '@/components/ui';
import { Confirm, OrgStatusBadge, PlanBadge, Stat, Th, relTime } from '@/components/admin/common';
import { Sparkline } from '@/components/admin/charts';

export default function OrgDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data, mutate } = useOrg(id);
  const [form, setForm] = useState({ name: '', plan: 'trial', deviceLimit: 0, seatLimit: 0, connectionLimit: 0, trialEndsAt: '' });
  const [del, setDel] = useState(false);
  const [impersonate, setImpersonate] = useState<{ id: string; name: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'devices' | 'members' | 'sessions' | 'audit'>('devices');

  useEffect(() => {
    if (!data) return;
    const o = data.org;
    setForm({ name: o.name, plan: o.plan, deviceLimit: o.limits.devices, seatLimit: o.limits.seats, connectionLimit: o.limits.connections, trialEndsAt: o.trialEndsAt ? o.trialEndsAt.slice(0, 10) : '' });
  }, [data]);

  const patch = async (body: Record<string, unknown>, ok = 'Salvo') => {
    setSaving(true);
    try { await api(`/api/admin/orgs/${id}`, { method: 'PATCH', body }); toast.success(ok); mutate(); }
    catch (e) { toast.error((e as Error).message); }
    finally { setSaving(false); }
  };

  if (!data) return <div className="space-y-4"><div className="skeleton h-10 w-72 rounded-lg" /><div className="skeleton h-40 rounded-2xl" /><div className="skeleton h-64 rounded-2xl" /></div>;
  const o = data.org;
  const online = data.devices.filter((d) => d.online).length;

  return (
    <>
      <Link href="/admin/empresas" className="mb-4 inline-flex items-center gap-1.5 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="h-4 w-4" />Empresas</Link>
      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid h-14 w-14 place-items-center rounded-2xl border border-line-2 bg-gradient-to-br from-surface-3 to-line font-display text-lg font-bold text-fg-2">{o.name.slice(0, 2).toUpperCase()}</div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-[26px] font-semibold leading-tight tracking-tight">{o.name}</h1>
              <PlanBadge plan={o.plan} /><OrgStatusBadge org={o} />
            </div>
            <div className="mt-1 text-sm text-fg-3">Criada em {dateTime(o.createdAt)} · <span className="font-mono text-xs">{o.id}</span></div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {o.stripeCustomerUrl && <Button variant="outline" onClick={() => window.open(o.stripeCustomerUrl!, '_blank')}><CreditCard className="h-4 w-4" />Stripe<ExternalLink className="h-3.5 w-3.5 text-fg-3" /></Button>}
          <Button variant="outline" onClick={() => { const owner = data.members.find((m) => m.role === 'OWNER'); if (owner) setImpersonate({ id: owner.user.id, name: owner.user.name }); }}><LogIn className="h-4 w-4" />Entrar como dono</Button>
          <Button variant="danger" onClick={() => setDel(true)}><Trash2 className="h-4 w-4" />Apagar</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Aparelhos" value={`${online}/${data.devices.length}`} icon={MonitorSmartphone} tone={online ? 'ok' : 'brand'} progress={(data.devices.length / Math.max(1, o.limits.devices)) * 100} sub={`online / cadastrados · limite ${o.limits.devices >= 1000 ? '∞' : o.limits.devices}`} />
        <Stat label="Equipe" value={data.members.length} icon={Users} sub={`${data.invitations.length} convite${data.invitations.length === 1 ? '' : 's'} pendente${data.invitations.length === 1 ? '' : 's'} · limite ${o.limits.seats}`} progress={((data.members.length + data.invitations.length) / Math.max(1, o.limits.seats)) * 100} />
        <Stat label="Sessões · 30 dias" value={num(data.usage.sessions30d)} icon={History} tone="cyan"><Sparkline data={data.usage.daily} tone="cyan" height={44} className="mt-3" /></Stat>
        <Stat label="Assinatura" value={data.stripe ? brl(data.stripe.amount) : o.plan === 'trial' ? 'Teste' : '—'} icon={CreditCard} tone={data.stripe?.status === 'active' ? 'ok' : 'brand'}
          sub={data.stripe ? <>{data.stripe.interval === 'year' ? 'por ano' : 'por mês'} · renova {data.stripe.periodEnd ? relTime(new Date(data.stripe.periodEnd * 1000)) : '—'}{data.stripe.cancelAtPeriodEnd && <span className="text-warn"> · cancela no fim</span>}</> : o.trialEndsAt ? `teste termina ${relTime(o.trialEndsAt)}` : 'sem assinatura no Stripe'} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <Card className="overflow-hidden">
            <div className="flex items-center gap-1 overflow-x-auto border-b border-line/70 px-3 pt-2">
              {([['devices', 'Aparelhos', data.devices.length], ['members', 'Equipe', data.members.length], ['sessions', 'Sessões', data.sessions.length], ['audit', 'Auditoria', data.audit.length]] as const).map(([k, l, n]) => (
                <button key={k} onClick={() => setTab(k)} className={`relative flex items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-sm font-medium transition ${tab === k ? 'text-fg' : 'text-fg-3 hover:text-fg-2'}`}>
                  {l}<span className="rounded-full bg-surface-3 px-1.5 text-[11px] tabular-nums text-fg-3">{n}</span>
                  {tab === k && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-gradient-to-r from-brand-400 to-cyan" />}
                </button>
              ))}
            </div>

            {tab === 'devices' && (
              <div className="overflow-x-auto"><table className="data-table w-full text-sm">
                <thead className="border-b border-line bg-bg-2/50"><tr><Th className="pl-5">Aparelho</Th><Th>Modelo</Th><Th>Agente</Th><Th>Grupo</Th><Th>IP</Th><Th>Visto</Th></tr></thead>
                <tbody className="divide-y divide-line/70">
                  {data.devices.map((d) => (
                    <tr key={d.id}>
                      <td className="px-4 py-2.5 pl-5"><span className="flex items-center gap-2.5"><StatusDot online={d.online} /><PlatformIcon p={d.platform} className="h-4 w-4 text-fg-3" /><span className="font-medium">{d.name}</span></span></td>
                      <td className="px-4 py-2.5 text-fg-2">{d.model ?? d.hostname ?? '—'}<div className="text-xs text-fg-3">{d.osVersion}</div></td>
                      <td className="px-4 py-2.5 font-mono text-xs text-fg-2">{d.agentVersion ?? '—'}</td>
                      <td className="px-4 py-2.5">{d.group ? <span className="flex items-center gap-1.5 text-fg-2"><span className="h-2 w-2 rounded-full" style={{ background: d.group.color }} />{d.group.name}</span> : <span className="text-fg-3">—</span>}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-fg-3">{d.lastIp ?? '—'}</td>
                      <td className="px-4 py-2.5 text-fg-2">{d.online ? <span className="text-ok">online</span> : timeAgo(d.lastSeenAt)}</td>
                    </tr>
                  ))}
                  {!data.devices.length && <tr><td colSpan={6} className="py-10 text-center text-fg-3">Nenhum aparelho vinculado</td></tr>}
                </tbody>
              </table></div>
            )}

            {tab === 'members' && (
              <div className="divide-y divide-line/70">
                {data.members.map((m) => (
                  <div key={m.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <Avatar name={m.user.name} className="ring-0 ring-offset-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2"><span className="truncate font-medium">{m.user.name}</span><Badge tone={m.role === 'OWNER' ? 'brand' : 'neutral'}>{ROLE_LABEL[m.role]}</Badge>{m.user.totpEnabled && <Badge tone="ok"><ShieldCheck className="h-3 w-3" />2FA</Badge>}{m.user.isPlatformAdmin && <Badge tone="warn">Super admin</Badge>}</div>
                      <div className="truncate text-xs text-fg-3">{m.user.email} · último login {m.user.lastLoginAt ? timeAgo(m.user.lastLoginAt) : 'nunca'}{m.groupIds.length > 0 && ` · ${m.groupIds.length} grupo(s)`}</div>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setImpersonate({ id: m.user.id, name: m.user.name })}><LogIn className="h-3.5 w-3.5" />Entrar como</Button>
                    <Link href={`/admin/usuarios?q=${encodeURIComponent(m.user.email)}`} className="text-xs text-brand-400 hover:text-cyan-300">Usuário</Link>
                  </div>
                ))}
                {data.invitations.map((i) => (
                  <div key={i.id} className="flex items-center gap-3 px-5 py-3 text-sm opacity-70">
                    <div className="grid h-8 w-8 place-items-center rounded-full border border-dashed border-line-2 text-fg-3"><Users className="h-3.5 w-3.5" /></div>
                    <div className="min-w-0 flex-1"><div className="truncate">{i.email}</div><div className="text-xs text-fg-3">Convite {ROLE_LABEL[i.role]} · expira {relTime(i.expiresAt)}</div></div>
                  </div>
                ))}
              </div>
            )}

            {tab === 'sessions' && (
              <div className="overflow-x-auto"><table className="data-table w-full text-sm">
                <thead className="border-b border-line bg-bg-2/50"><tr><Th className="pl-5">Aparelho</Th><Th>Quem</Th><Th>Início</Th><Th>Duração</Th><Th>IP</Th></tr></thead>
                <tbody className="divide-y divide-line/70">
                  {data.sessions.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5 pl-5"><span className="flex items-center gap-2"><PlatformIcon p={s.device.platform} className="h-4 w-4 text-fg-3" />{s.device.name}</span></td>
                      <td className="px-4 py-2.5 text-fg-2">{s.userName ?? (s.kind === 'SUPPORT_CODE' ? 'Suporte por código' : '—')}</td>
                      <td className="px-4 py-2.5 text-fg-2">{dateTime(s.startedAt)}</td>
                      <td className="px-4 py-2.5">{s.endedAt ? duration(Math.round((new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 1000)) : <Badge tone="ok"><StatusDot online className="h-1.5 w-1.5" />agora</Badge>}</td>
                      <td className="px-4 py-2.5 font-mono text-xs text-fg-3">{s.ip ?? '—'}</td>
                    </tr>
                  ))}
                  {!data.sessions.length && <tr><td colSpan={5} className="py-10 text-center text-fg-3">Nenhuma sessão ainda</td></tr>}
                </tbody>
              </table></div>
            )}

            {tab === 'audit' && (
              <div className="divide-y divide-line/70">
                {data.audit.map((l) => (
                  <div key={l.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 truncate"><b className="font-medium">{l.userName ?? 'Sistema'}</b> <span className="text-fg-2">{actionLabel(l.action)}</span>{l.meta && typeof l.meta.admin === 'string' && <span className="ml-2 rounded bg-warn/15 px-1.5 py-0.5 text-[11px] text-warn">por {l.meta.admin}</span>}</span>
                    <span className="shrink-0 text-xs text-fg-3">{dateTime(l.createdAt)}</span>
                  </div>
                ))}
                {!data.audit.length && <div className="py-10 text-center text-sm text-fg-3">Nada registrado</div>}
              </div>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title="Plano e limites" desc="Alterações manuais valem até o próximo evento do Stripe" icon={<Building2 className="h-4 w-4" />} />
            <form className="space-y-3 p-5" onSubmit={(e) => { e.preventDefault(); patch({ name: form.name, plan: form.plan, deviceLimit: form.deviceLimit, seatLimit: form.seatLimit, connectionLimit: form.connectionLimit, trialEndsAt: form.trialEndsAt ? new Date(form.trialEndsAt + 'T23:59:59').toISOString() : null }); }}>
              <Input label="Nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <div className="grid grid-cols-2 gap-3">
                <Select label="Plano" value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>
                  {['trial', 'solo', 'team', 'pro', 'custom', 'canceled'].map((p) => <option key={p} value={p}>{PLAN_LABEL[p]}</option>)}
                </Select>
                <Input label="Fim do teste" type="date" value={form.trialEndsAt} onChange={(e) => setForm({ ...form, trialEndsAt: e.target.value })} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Input label="Aparelhos" type="number" min={0} value={form.deviceLimit} onChange={(e) => setForm({ ...form, deviceLimit: +e.target.value })} />
                <Input label="Usuários" type="number" min={0} value={form.seatLimit} onChange={(e) => setForm({ ...form, seatLimit: +e.target.value })} />
                <Input label="Acessos" type="number" min={0} value={form.connectionLimit} onChange={(e) => setForm({ ...form, connectionLimit: +e.target.value })} hint="simultâneos" />
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button type="submit" loading={saving}><Save className="h-4 w-4" />Salvar</Button>
                <Button type="button" variant="outline" onClick={() => patch({ plan: form.plan, applyPlanLimits: true }, 'Limites do plano aplicados')} disabled={!['solo', 'team', 'pro'].includes(form.plan)}>Aplicar limites do plano</Button>
              </div>
            </form>
            <div className="border-t border-line/70 p-5">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-3">Atalhos</div>
              <div className="flex flex-wrap gap-2">
                {[7, 15, 30].map((d) => <Button key={d} variant="secondary" size="sm" onClick={() => patch({ extendTrialDays: d }, `Teste estendido em ${d} dias`)}><CalendarPlus className="h-3.5 w-3.5" />+{d} dias de teste</Button>)}
                {o.limits.connections === 0 && <Button variant="secondary" size="sm" onClick={() => patch({ plan: 'trial', extendTrialDays: 7 }, 'Acesso reativado por 7 dias')}><KeyRound className="h-3.5 w-3.5" />Reativar 7 dias</Button>}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Cobrança" icon={<CreditCard className="h-4 w-4" />} action={data.stripe && <a href={data.stripe.url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-sm text-brand-400 hover:text-cyan-300">Stripe<ExternalLink className="h-3.5 w-3.5" /></a>} />
            <div className="p-5">
              <Kv items={[
                ['Status', o.subscriptionStatus ?? '—'],
                ['Cliente', o.stripeCustomerId ? <span className="font-mono text-xs">{o.stripeCustomerId}</span> : '—'],
                ['Assinatura', o.stripeSubscriptionId ? <span className="font-mono text-xs">{o.stripeSubscriptionId}</span> : '—'],
                ...(data.stripe ? [['Valor', `${brl(data.stripe.amount)} / ${data.stripe.interval === 'year' ? 'ano' : 'mês'}`], ['Desde', dateTime(new Date(data.stripe.startedAt * 1000))], ['Renova', data.stripe.periodEnd ? dateTime(new Date(data.stripe.periodEnd * 1000)) : '—']] as [string, string][] : []),
              ]} />
            </div>
          </Card>

          {data.groups.length > 0 && (
            <Card>
              <CardHeader title="Grupos" icon={<MonitorSmartphone className="h-4 w-4" />} />
              <div className="flex flex-wrap gap-2 p-5">{data.groups.map((g) => <Badge key={g.id} tone="neutral"><span className="h-2 w-2 rounded-full" style={{ background: g.color }} />{g.name}<span className="text-fg-3">· {g.devices}</span></Badge>)}</div>
            </Card>
          )}
        </div>
      </div>

      <Confirm open={!!impersonate} onClose={() => setImpersonate(null)} danger={false} title={`Entrar como ${impersonate?.name ?? ''}`} confirmText="Entrar na conta"
        desc={<>Você vai ver o painel exatamente como <b>{impersonate?.name}</b> vê, por até 2 horas. A empresa recebe um registro na auditoria com o seu e-mail. Para voltar, use o aviso no topo do painel.</>}
        onConfirm={async () => { await api(`/api/admin/orgs/${id}/impersonate`, { body: { userId: impersonate!.id } }); router.push('/painel'); }} />
      <Confirm open={del} onClose={() => setDel(false)} title="Apagar empresa" word={o.name.split(' ')[0].toUpperCase()} confirmText="Apagar tudo"
        desc={<>Apaga <b>{o.name}</b> com {data.devices.length} aparelho(s), {data.members.length} membro(s), sessões e auditoria. Aparelhos conectados são desvinculados na hora. Usuários que ficarem sem empresa também são removidos.</>}
        onConfirm={async () => { await api(`/api/admin/orgs/${id}`, { method: 'DELETE' }); toast.success('Empresa apagada'); router.replace('/admin/empresas'); }} />
    </>
  );
}
