'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import {
  AppWindow, ArrowLeft, ArrowUp, Battery, Cpu, File, Folder, HardDrive, History, Info, Lock, MemoryStick, MessageSquare, MonitorPlay, Play,
  Power, RefreshCw, Settings2, Square, Terminal, Thermometer, Trash2, Wifi,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, fetcher } from '@/lib/api';
import { useDevice, useGroups, useMe } from '@/lib/hooks';
import { dateTime, duration, mb, PLATFORM_LABEL, timeAgo, uptime } from '@/lib/format';
import type { AuditEntry, Device } from '@/lib/types';
import { PlatformIcon, Thumb } from '@/components/DeviceCard';
import { Badge, Button, Card, CardHeader, cn, Empty, IconTile, Input, Kv, Modal, Progress, Select, Spinner, StatusDot } from '@/components/ui';

type Tab = 'geral' | 'apps' | 'arquivos' | 'terminal' | 'historico' | 'config';

async function cmd<T = unknown>(id: string, name: string, params?: Record<string, unknown>, auth?: { password: string }) {
  const r = await api<{ data: T }>(`/api/devices/${id}/command`, { body: { name, params, ...(auth ? { auth } : {}) } });
  return r.data;
}

function Meter({ icon: I, label, value, pct, tone }: { icon: React.ElementType; label: string; value: string; pct?: number; tone?: 'ok' | 'warn' | 'err' }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-fg-3">{label}</span>
        <IconTile tone={tone === 'ok' || !tone ? 'brand' : tone} className="h-8 w-8"><I className="h-4 w-4" /></IconTile>
      </div>
      <div className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</div>
      {pct !== undefined && <Progress value={Math.max(2, pct)} tone={tone === 'ok' ? undefined : tone} className="mt-3" />}
    </Card>
  );
}

function Overview({ d }: { d: Device }) {
  const t = d.telemetry ?? {};
  const ramPct = t.ramTotalMb && t.ramFreeMb != null ? 100 - (t.ramFreeMb / t.ramTotalMb) * 100 : undefined;
  const diskPct = t.storageTotalMb && t.storageFreeMb != null ? 100 - (t.storageFreeMb / t.storageTotalMb) * 100 : undefined;
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Meter icon={MemoryStick} label="Memória" value={ramPct !== undefined ? `${Math.round(ramPct)}%` : '—'} pct={ramPct} tone={ramPct && ramPct > 90 ? 'err' : ramPct && ramPct > 75 ? 'warn' : 'ok'} />
        <Meter icon={HardDrive} label="Armazenamento livre" value={mb(t.storageFreeMb)} pct={diskPct} tone={t.storageFreeMb != null && t.storageFreeMb < 500 ? 'err' : 'ok'} />
        {t.battery ? <Meter icon={Battery} label={t.battery.charging ? 'Bateria (carregando)' : 'Bateria'} value={`${t.battery.level}%`} pct={t.battery.level} tone={t.battery.level < 15 ? 'err' : 'ok'} />
          : <Meter icon={Cpu} label="CPU" value={t.cpuPct != null ? `${Math.round(t.cpuPct)}%` : '—'} pct={t.cpuPct} />}
        <Meter icon={Thermometer} label="Temperatura" value={t.tempC != null ? `${Math.round(t.tempC)} °C` : '—'} pct={t.tempC} tone={t.tempC && t.tempC > 80 ? 'err' : t.tempC && t.tempC > 65 ? 'warn' : 'ok'} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Aparelho" icon={<Info className="h-4 w-4" />} />
          <div className="p-5">
            <Kv items={[
              ['Plataforma', PLATFORM_LABEL[d.platform]],
              ['Fabricante', d.manufacturer ?? '—'],
              ['Modelo', d.model ?? '—'],
              ['Sistema', d.osVersion ?? '—'],
              ['Tela', d.info?.screen ? `${d.info.screen.w} × ${d.info.screen.h}` : '—'],
              ['Versão do agente', d.agentVersion ?? '—'],
              ['Controle', d.info?.root ? <Badge tone="ok">root</Badge> : d.info?.a11y ? <Badge tone="ok">acessibilidade</Badge> : <Badge tone="warn">só visualização</Badge>],
              ['Vinculado em', dateTime(d.createdAt)],
            ]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Rede e estado" icon={<Wifi className="h-4 w-4" />} />
          <div className="p-5">
            <Kv items={[
              ['Status', <span key="s" className="inline-flex items-center gap-2"><StatusDot online={d.online} />{d.online ? `Online desde ${d.onlineSince ? timeAgo(new Date(d.onlineSince)).replace('há ', '') : ''}` : `Visto ${timeAgo(d.lastSeenAt)}`}</span>],
              ['IP local', <span key="ip" className="font-mono">{t.ipLocal ?? '—'}</span>],
              ['IP público', <span key="pip" className="font-mono">{d.lastIp ?? '—'}</span>],
              ['Conexão', t.network ? `${t.network}${t.wifiSignal != null ? ` · sinal ${t.wifiSignal}%` : ''}` : '—'],
              ['Ligado há', uptime(t.uptimeSec)],
              ['App em primeiro plano', t.foregroundApp ?? '—'],
              ['Tela', t.screenOn === undefined ? '—' : t.screenOn ? 'ligada' : 'desligada'],
              ['RAM total', mb(t.ramTotalMb)],
            ]} />
          </div>
        </Card>
      </div>
    </div>
  );
}

function Apps({ d }: { d: Device }) {
  const [apps, setApps] = useState<{ package: string; label: string; version?: string; system?: boolean }[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('');
  async function load() {
    setLoading(true);
    try { setApps((await cmd<{ apps: typeof apps }>(d.id, 'list_apps')).apps ?? []); } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }
  useEffect(() => { if (d.online) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [d.id]);
  if (!d.online) return <Card><Empty icon={<AppWindow className="h-7 w-7" />} title="Aparelho offline" desc="A lista de apps aparece quando o aparelho estiver online." /></Card>;
  const list = (apps ?? []).filter((a) => !filter || a.label.toLowerCase().includes(filter.toLowerCase()) || a.package.includes(filter));
  return (
    <Card>
      <CardHeader title="Aplicativos" desc={apps ? `${apps.length} instalados` : undefined} icon={<AppWindow className="h-4 w-4" />}
        action={<div className="flex gap-2"><Input placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} className="h-8 w-48" /><Button size="sm" variant="outline" onClick={load} loading={loading}><RefreshCw className="h-3.5 w-3.5" /></Button></div>} />
      {!apps ? <div className="grid place-items-center p-10"><Spinner /></div> : (
        <div className="max-h-[560px] divide-y divide-line overflow-y-auto">
          {list.map((a) => (
            <div key={a.package} className="flex items-center gap-3 px-5 py-2.5">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-surface-3 text-xs font-bold text-fg-2">{a.label.slice(0, 1).toUpperCase()}</div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{a.label} {a.system && <Badge className="ml-1">sistema</Badge>}</div>
                <div className="truncate font-mono text-xs text-fg-3">{a.package}{a.version ? ` · ${a.version}` : ''}</div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => cmd(d.id, 'open_app', { package: a.package }).then(() => toast.success('Abrindo…')).catch((e) => toast.error(e.message))}><Play className="h-3.5 w-3.5" />Abrir</Button>
              <Button size="sm" variant="ghost" onClick={() => cmd(d.id, 'stop_app', { package: a.package }).then(() => toast.success('Parado')).catch((e) => toast.error(e.message))}><Square className="h-3.5 w-3.5" /></Button>
              {!a.system && (
                <Button size="sm" variant="ghost" className="text-err" onClick={() => confirm(`Desinstalar ${a.label}?`) && cmd(d.id, 'uninstall_app', { package: a.package }).then(() => { toast.success('Pedido enviado'); load(); }).catch((e) => toast.error(e.message))}><Trash2 className="h-3.5 w-3.5" /></Button>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

type Guard = <T = unknown>(name: string, params?: Record<string, unknown>) => Promise<T>;

/** Mensagens de recusa do próprio computador (permissões do app NodeGate). */
const DENIED = new Set(['permission', 'path_denied', 'blocked', 'session_required', 'locked', 'cancelled']);

/**
 * Comandos de gerenciamento (arquivos, programas, terminal) precisam da senha de acesso do
 * computador quando não há acesso à tela autorizado. Pede a senha, repassa e repete o comando.
 * A senha não fica guardada no navegador: o computador libera esta pessoa por 15 minutos.
 */
function useGuard(id: string) {
  const [ask, setAsk] = useState<{ msg: string; resolve: (v: string | null) => void } | null>(null);
  const [pw, setPw] = useState('');
  const guard: Guard = async <T,>(name: string, params?: Record<string, unknown>) => {
    let auth: { password: string } | undefined;
    for (let i = 0; i < 5; i++) {
      try { return await cmd<T>(id, name, params, auth); }
      catch (e) {
        const code = (e as ApiError).code;
        if (code !== 'auth_required' && code !== 'bad_password') throw e;
        const p = await new Promise<string | null>((resolve) => {
          setPw('');
          setAsk({ msg: code === 'bad_password' ? 'Senha incorreta. Tente de novo.' : (e as Error).message, resolve });
        });
        if (!p) throw new ApiError(403, 'É preciso a senha de acesso do computador.', 'cancelled');
        auth = { password: p };
      }
    }
    throw new ApiError(403, 'Muitas tentativas.', 'cancelled');
  };
  const close = (v: string | null) => { ask?.resolve(v); setAsk(null); };
  const modal = (
    <Modal open={!!ask} onClose={() => close(null)} title="Senha de acesso do computador">
      <form onSubmit={(e) => { e.preventDefault(); if (pw) close(pw); }} className="space-y-4">
        <p className="text-sm text-fg-2">{ask?.msg}</p>
        <Input type="password" autoFocus placeholder="Senha fixa ou senha variável" value={pw} onChange={(e) => setPw(e.target.value)} />
        <p className="text-xs text-fg-3">A senha é conferida no próprio computador; o painel não a guarda. Ela libera arquivos, programas e terminal por 15 minutos e fica registrada no histórico do computador.</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => close(null)}>Cancelar</Button>
          <Button type="submit" disabled={!pw}><Lock className="h-4 w-4" />Liberar</Button>
        </div>
      </form>
    </Modal>
  );
  return { guard, modal };
}

function Denied({ msg, onRetry }: { msg: string; onRetry?: () => void }) {
  return <Card><Empty icon={<Lock className="h-7 w-7" />} title="Não liberado neste computador" desc={msg} action={onRetry && <Button variant="outline" onClick={onRetry}>Tentar de novo</Button>} /></Card>;
}

function Files({ d, guard }: { d: Device; guard: Guard }) {
  type Dir = { path: string; parent?: string; items: { n: string; d: boolean; s: number; m?: number }[]; roots?: string[]; perms?: { modify: boolean; programs: boolean; mode: string } };
  const [dir, setDir] = useState<Dir | null>(null);
  const [denied, setDenied] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  async function open(path?: string) {
    setLoading(true);
    try { setDir(await guard<Dir>('list_files', path ? { path } : {})); setDenied(null); }
    catch (e) { if (DENIED.has((e as ApiError).code ?? '')) setDenied((e as Error).message); else toast.error((e as Error).message); }
    finally { setLoading(false); }
  }
  useEffect(() => { if (d.online) open(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [d.id]);
  if (!d.online) return <Card><Empty icon={<Folder className="h-7 w-7" />} title="Aparelho offline" /></Card>;
  if (denied && !dir) return <Denied msg={denied} onRetry={() => open()} />;
  const join = (a: string, b: string) => (a.endsWith('/') || a.endsWith('\\') ? a + b : a + (a.includes('\\') ? '\\' : '/') + b);
  async function remove(name: string) {
    if (!dir || !confirm(`Excluir "${name}" do computador? Não dá para desfazer.`)) return;
    try { await guard('delete_file', { path: join(dir.path, name) }); toast.success('Arquivo excluído'); open(dir.path); }
    catch (e) { toast.error((e as Error).message); }
  }
  async function run(name: string) {
    if (!dir || !confirm(`Abrir "${name}" no computador? Se for um instalador, ele começa a instalação na tela da pessoa.`)) return;
    try { await guard('open_file', { path: join(dir.path, name) }); toast.success('Abrindo no computador…'); }
    catch (e) { toast.error((e as Error).message); }
  }
  return (
    <Card>
      <CardHeader title="Arquivos" desc={<span className="font-mono">{dir?.path ?? '…'}</span>} icon={<Folder className="h-4 w-4" />}
        action={<Button size="sm" variant="outline" onClick={() => open(dir?.path)} loading={loading}><RefreshCw className="h-3.5 w-3.5" /></Button>} />
      {dir?.roots && dir.roots.length > 1 && (
        <div className="flex flex-wrap gap-2 border-b border-line px-5 py-2">{dir.roots.map((r) => <button key={r} onClick={() => open(r)}><Badge tone={r === dir.path ? 'brand' : 'neutral'}>{r}</Badge></button>)}</div>
      )}
      {dir?.perms?.mode === 'folders' && (
        <div className="border-b border-line px-5 py-2 text-xs text-fg-3">Só as pastas liberadas pela pessoa no app NodeGate deste computador.</div>
      )}
      <div className="max-h-[560px] divide-y divide-line overflow-y-auto text-sm">
        {dir?.parent && <button onClick={() => open(dir.parent)} className="flex w-full items-center gap-3 px-5 py-2.5 text-fg-2 hover:bg-surface-2"><ArrowUp className="h-4 w-4" />..</button>}
        {dir?.items.map((f) => (
          <div key={f.n} onClick={() => f.d && open(join(dir.path, f.n))} className={cn('group flex w-full items-center gap-3 px-5 py-2 text-left', f.d ? 'cursor-pointer hover:bg-surface-2' : 'cursor-default')}>
            {f.d ? <Folder className="h-4 w-4 text-brand-400" /> : <File className="h-4 w-4 text-fg-3" />}
            <span className="flex-1 truncate">{f.n}</span>
            {!f.d && <span className="text-xs text-fg-3">{f.s >= 1048576 ? `${(f.s / 1048576).toFixed(1)} MB` : `${Math.ceil(f.s / 1024)} KB`}</span>}
            {!f.d && dir.perms?.programs && <Button size="sm" variant="ghost" title="Abrir / instalar no computador" onClick={(e) => { e.stopPropagation(); run(f.n); }}><Play className="h-3.5 w-3.5" /></Button>}
            {!f.d && dir.perms?.modify && <Button size="sm" variant="ghost" className="text-err" title="Excluir" onClick={(e) => { e.stopPropagation(); remove(f.n); }}><Trash2 className="h-3.5 w-3.5" /></Button>}
          </div>
        ))}
        {dir && !dir.items.length && <div className="px-5 py-8 text-center text-fg-3">Pasta vazia</div>}
      </div>
    </Card>
  );
}

function Shell({ d, guard }: { d: Device; guard: Guard }) {
  const [lines, setLines] = useState<{ k: 'in' | 'out' | 'err'; t: string }[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<string[]>([]);
  const [hi, setHi] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [lines]);
  async function run(e: React.FormEvent) {
    e.preventDefault();
    const c = input.trim();
    if (!c || busy) return;
    if (c === 'clear' || c === 'cls') { setLines([]); setInput(''); return; }
    setLines((l) => [...l, { k: 'in', t: c }]); setHist((h) => [c, ...h].slice(0, 50)); setHi(-1); setInput(''); setBusy(true);
    try {
      const r = await guard<{ out?: string; err?: string; code?: number }>('shell', { cmd: c, timeoutMs: 50000 });
      setLines((l) => [...l, ...(r.out ? [{ k: 'out' as const, t: r.out }] : []), ...(r.err ? [{ k: 'err' as const, t: r.err }] : []), ...(r.code ? [{ k: 'err' as const, t: `código de saída ${r.code}` }] : [])]);
    } catch (err) { setLines((l) => [...l, { k: 'err', t: (err as Error).message }]); } finally { setBusy(false); }
  }
  const prompt = d.platform === 'WINDOWS' ? 'PS>' : d.info?.root ? '#' : '$';
  return (
    <Card className="overflow-hidden">
      <CardHeader title="Terminal" desc={d.platform === 'WINDOWS' ? 'PowerShell como SYSTEM' : d.info?.root ? 'Shell com root' : 'Shell do app (sem root)'} icon={<Terminal className="h-4 w-4" />} />
      <div className="h-[460px] overflow-y-auto bg-[#030712] p-4 font-mono text-[13px] leading-relaxed" onClick={() => document.getElementById('shellin')?.focus()}>
        {!d.online && <div className="text-warn">Aparelho offline.</div>}
        {lines.map((l, i) => (
          <pre key={i} className={cn('whitespace-pre-wrap break-all', l.k === 'in' ? 'text-cyan' : l.k === 'err' ? 'text-err' : 'text-fg-2')}>{l.k === 'in' ? `${prompt} ${l.t}` : l.t}</pre>
        ))}
        <form onSubmit={run} className="flex items-center gap-2">
          <span className="text-cyan">{prompt}</span>
          <input id="shellin" value={input} onChange={(e) => setInput(e.target.value)} disabled={!d.online || busy} autoComplete="off" spellCheck={false}
            onKeyDown={(e) => {
              if (e.key === 'ArrowUp' && hist.length) { const n = Math.min(hi + 1, hist.length - 1); setHi(n); setInput(hist[n]); e.preventDefault(); }
              if (e.key === 'ArrowDown') { const n = hi - 1; setHi(n); setInput(n >= 0 ? hist[n] : ''); e.preventDefault(); }
            }}
            className="flex-1 bg-transparent text-fg outline-none" />
          {busy && <Spinner className="h-3.5 w-3.5" />}
        </form>
        <div ref={end} />
      </div>
    </Card>
  );
}

function HistoryTab({ d }: { d: Device }) {
  const { data: s } = useSWR<{ sessions: { id: string; startedAt: string; endedAt: string | null; userName: string | null; endReason: string | null }[] }>(`/api/sessions?deviceId=${d.id}&take=30`, fetcher);
  const { data: a } = useSWR<{ logs: AuditEntry[] }>(`/api/audit?deviceId=${d.id}&take=50`, fetcher);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Sessões remotas" icon={<MonitorPlay className="h-4 w-4" />} />
        <div className="divide-y divide-line">
          {s?.sessions.map((x) => (
            <div key={x.id} className="flex items-center justify-between px-5 py-3 text-sm">
              <div><div className="font-medium">{x.userName ?? 'Suporte por código'}</div><div className="text-xs text-fg-3">{dateTime(x.startedAt)}</div></div>
              {x.endedAt ? <span className="text-fg-2">{duration(Math.round((new Date(x.endedAt).getTime() - new Date(x.startedAt).getTime()) / 1000))}</span> : <Badge tone="ok">em andamento</Badge>}
            </div>
          ))}
          {s && !s.sessions.length && <div className="px-5 py-8 text-center text-sm text-fg-3">Nenhuma sessão ainda</div>}
        </div>
      </Card>
      <Card>
        <CardHeader title="Atividade" icon={<History className="h-4 w-4" />} />
        <div className="max-h-[520px] divide-y divide-line overflow-y-auto">
          {a?.logs.map((l) => (
            <div key={l.id} className="px-5 py-3 text-sm">
              <div><span className="font-medium">{l.userName ?? 'Sistema'}</span> <span className="text-fg-2">{l.action}</span></div>
              <div className="text-xs text-fg-3">{dateTime(l.createdAt)}{l.ip ? ` · ${l.ip}` : ''}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Config({ d, onChange }: { d: Device; onChange: () => void }) {
  const router = useRouter();
  const { data: groups } = useGroups();
  const [f, setF] = useState({ name: d.name, groupId: d.group?.id ?? '', tags: d.tags.join(', '), notes: d.notes ?? '', showSessionBanner: d.showSessionBanner });
  const [saving, setSaving] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      await api(`/api/devices/${d.id}`, { method: 'PATCH', body: { name: f.name, groupId: f.groupId || null, tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), notes: f.notes || null, showSessionBanner: f.showSessionBanner } });
      toast.success('Salvo'); onChange();
    } catch (err) { toast.error((err as Error).message); } finally { setSaving(false); }
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <Card>
        <CardHeader title="Configurações do aparelho" icon={<Settings2 className="h-4 w-4" />} />
        <form onSubmit={save} className="space-y-4 p-5">
          <Input label="Nome" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          <Select label="Grupo" value={f.groupId} onChange={(e) => setF({ ...f, groupId: e.target.value })}>
            <option value="">Sem grupo</option>
            {groups?.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </Select>
          <Input label="Tags" hint="Separadas por vírgula" value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} />
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-fg-2">Anotações</span>
            <textarea rows={4} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className="w-full rounded-xl border border-line-2 bg-bg-2 p-3 text-sm outline-none focus:border-brand" />
          </label>
          <label className="flex items-start gap-3 rounded-xl border border-line p-4">
            <input type="checkbox" className="mt-1 accent-brand" checked={f.showSessionBanner} onChange={(e) => setF({ ...f, showSessionBanner: e.target.checked })} />
            <span><span className="block text-sm font-medium">Avisar na tela durante o acesso</span><span className="text-xs text-fg-3">Mostra um aviso discreto no aparelho enquanto alguém está conectado. Desligue em TVs de sinalização.</span></span>
          </label>
          <div className="flex justify-end"><Button type="submit" loading={saving}>Salvar alterações</Button></div>
        </form>
      </Card>
      <Card className="h-fit border-err/30">
        <CardHeader title="Zona de perigo" />
        <div className="space-y-3 p-5 text-sm text-fg-2">
          <p>Remover desvincula o aparelho da conta. O app volta a pedir um código de vinculação.</p>
          <Button variant="danger" onClick={async () => {
            if (!confirm(`Remover "${d.name}" da conta?`)) return;
            await api(`/api/devices/${d.id}`, { method: 'DELETE' }); toast.success('Aparelho removido'); router.replace('/painel/aparelhos');
          }}><Trash2 className="h-4 w-4" />Remover aparelho</Button>
        </div>
      </Card>
    </div>
  );
}

export default function DevicePage() {
  const { id } = useParams<{ id: string }>();
  const { data, mutate, error } = useDevice(id);
  const { data: me } = useMe();
  const [tab, setTab] = useState<Tab>('geral');
  const [msgOpen, setMsgOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const { guard, modal: authModal } = useGuard(id);

  useEffect(() => { if (data?.device.online) api(`/api/devices/${id}/thumbnail/refresh`, { method: 'POST' }).catch(() => {}); }, [id, data?.device.online]);

  if (error) return <Card><Empty icon={<Info className="h-7 w-7" />} title="Aparelho não encontrado" action={<Button href="/painel/aparelhos" variant="outline">Voltar</Button>} /></Card>;
  if (!data) return <div className="grid place-items-center py-24"><Spinner /></div>;
  const d = data.device;
  const manage = me?.role === 'OWNER' || me?.role === 'ADMIN';
  const control = me?.role !== 'VIEWER';

  const run = (name: string, params?: Record<string, unknown>, ok = 'Comando enviado') =>
    cmd(id, name, params).then(() => toast.success(ok)).catch((e) => toast.error(e.message));

  const TABS: [Tab, string, React.ElementType, boolean][] = [
    ['geral', 'Visão geral', Info, true], ['apps', 'Aplicativos', AppWindow, control && d.platform !== 'WINDOWS'], ['arquivos', 'Arquivos', Folder, control],
    ['terminal', 'Terminal', Terminal, manage], ['historico', 'Histórico', History, true], ['config', 'Configurações', Settings2, manage],
  ];

  return (
    <>
      <Link href="/painel/aparelhos" className="group mb-4 inline-flex items-center gap-1.5 text-sm text-fg-3 transition hover:text-fg"><ArrowLeft className="h-4 w-4 transition group-hover:-translate-x-0.5" />Aparelhos</Link>
      <Card className="relative mb-6 overflow-hidden">
        <div className={cn('pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full blur-3xl', d.online ? 'bg-brand/20' : 'bg-surface-3/40')} />
        <div className="relative grid gap-0 md:grid-cols-[360px_1fr]">
          <div className="relative aspect-video border-b border-line md:aspect-auto md:min-h-[210px] md:border-b-0 md:border-r">
            <Thumb d={d} className="!absolute inset-0" />
            {d.online && control && (
              <Link href={`/painel/aparelhos/${d.id}/remoto`} className="group absolute inset-0 grid place-items-center bg-black/0 transition hover:bg-black/40">
                <span className="flex items-center gap-2 rounded-full bg-gradient-brand px-4 py-2 text-sm font-semibold text-white opacity-0 shadow-xl transition group-hover:opacity-100"><MonitorPlay className="h-4 w-4" />Acessar</span>
              </Link>
            )}
          </div>
          <div className="flex flex-col justify-between gap-5 p-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-[26px] font-semibold tracking-tight">{d.name}</h1>
                <Badge tone={d.online ? 'ok' : 'neutral'}><StatusDot online={d.online} className="h-1.5 w-1.5" />{d.online ? 'Online' : `Offline · ${timeAgo(d.lastSeenAt)}`}</Badge>
                {d.group && <Badge><span className="h-1.5 w-1.5 rounded-full" style={{ background: d.group.color }} />{d.group.name}</Badge>}
              </div>
              <div className="mt-1 flex items-center gap-2 text-sm text-fg-3">
                <PlatformIcon p={d.platform} className="h-4 w-4" />{PLATFORM_LABEL[d.platform]} · {[d.manufacturer, d.model].filter(Boolean).join(' ') || '—'} · {d.osVersion ?? ''}
              </div>
              {d.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{d.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>}
            </div>
            {control && (
              <div className="flex flex-wrap gap-2">
                <Button href={`/painel/aparelhos/${d.id}/remoto`} disabled={!d.online} className={!d.online ? 'pointer-events-none opacity-50' : ''}><MonitorPlay className="h-4 w-4" />Acesso remoto</Button>
                <Button variant="outline" disabled={!d.online} onClick={() => api(`/api/devices/${id}/thumbnail/refresh`, { method: 'POST' }).then(() => { toast.success('Atualizando a imagem…'); setTimeout(() => mutate(), 2500); })}><RefreshCw className="h-4 w-4" />Atualizar tela</Button>
                <Button variant="outline" disabled={!d.online} onClick={() => setMsgOpen(true)}><MessageSquare className="h-4 w-4" />Mensagem</Button>
                <Button variant="outline" disabled={!d.online} onClick={() => confirm('Reiniciar o aparelho?') && run('reboot', undefined, 'Reiniciando…')}><Power className="h-4 w-4" />Reiniciar</Button>
              </div>
            )}
          </div>
        </div>
      </Card>

      <div className="no-scrollbar -mx-4 mb-6 max-w-[100vw] overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="inline-flex gap-1 rounded-2xl border border-line bg-bg-2/70 p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,.3)]">
          {TABS.filter((t) => t[3]).map(([k, label, I]) => (
            <button key={k} onClick={() => setTab(k)} className={cn('flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition',
              tab === k ? 'bg-surface-3 text-fg shadow-[0_1px_2px_rgba(0,0,0,.4),inset_0_1px_0_rgba(255,255,255,.06)]' : 'text-fg-3 hover:text-fg')}>
              <I className={cn('h-4 w-4', tab === k && 'text-cyan-300')} />{label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'geral' && <Overview d={d} />}
      {tab === 'apps' && <Apps d={d} />}
      {tab === 'arquivos' && <Files d={d} guard={guard} />}
      {tab === 'terminal' && <Shell d={d} guard={guard} />}
      {authModal}
      {tab === 'historico' && <HistoryTab d={d} />}
      {tab === 'config' && <Config d={d} onChange={() => mutate()} />}

      <Modal open={msgOpen} onClose={() => setMsgOpen(false)} title="Mostrar mensagem na tela">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run('message', { title: 'Mensagem', text: msg, seconds: 15 }, 'Mensagem enviada'); setMsgOpen(false); setMsg(''); }}>
          <textarea autoFocus rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} required className="w-full rounded-xl border border-line-2 bg-bg-2 p-3 text-sm outline-none focus:border-brand" placeholder="Ex.: Manutenção em 5 minutos" />
          <div className="flex justify-end gap-2"><Button variant="ghost" type="button" onClick={() => setMsgOpen(false)}>Cancelar</Button><Button type="submit">Enviar</Button></div>
        </form>
      </Modal>
    </>
  );
}
