'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  FolderPlus, LayoutGrid, List, MonitorPlay, MonitorSmartphone, MoreHorizontal, Pencil, Plus, Power, RefreshCw, Tag, Trash2, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useDevices, useGroups, useMe } from '@/lib/hooks';
import { PLATFORM_LABEL, timeAgo } from '@/lib/format';
import type { Group } from '@/lib/types';
import { AddDeviceModal } from '@/components/AddDeviceModal';
import { DeviceCard, PlatformIcon, Thumb } from '@/components/DeviceCard';
import { Badge, Button, Card, cn, Empty, Input, Modal, PageHeader, SearchInput, Segmented, Select, StatusDot } from '@/components/ui';

const COLORS = ['#0a5cff', '#00c8ff', '#22d39a', '#ffb547', '#ff5470', '#a259ff', '#ff7ac6', '#8a94b8'];

function GroupModal({ group, open, onClose, onSaved }: { group: Group | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  useEffect(() => { setName(group?.name ?? ''); setColor(group?.color ?? COLORS[0]); }, [group, open]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (group) await api(`/api/groups/${group.id}`, { method: 'PATCH', body: { name, color } });
      else await api('/api/groups', { body: { name, color } });
      onSaved(); onClose();
    } catch (err) { toast.error((err as Error).message); }
  }
  return (
    <Modal open={open} onClose={onClose} title={group ? 'Editar grupo' : 'Novo grupo'}>
      <form onSubmit={save} className="space-y-4">
        <Input label="Nome" required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Loja Centro, Recepção…" />
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-fg-2">Cor</span>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} className={cn('h-8 w-8 rounded-full ring-offset-2 ring-offset-surface', color === c && 'ring-2 ring-white')} style={{ background: c }} />
            ))}
          </div>
        </div>
        <div className="flex justify-end gap-2">
          {group && (
            <Button type="button" variant="danger" className="mr-auto" onClick={async () => {
              if (!confirm('Remover o grupo? Os aparelhos ficam sem grupo.')) return;
              await api(`/api/groups/${group.id}`, { method: 'DELETE' }); onSaved(); onClose();
            }}><Trash2 className="h-4 w-4" />Remover</Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit">Salvar</Button>
        </div>
      </form>
    </Modal>
  );
}

function DevicesPage() {
  const router = useRouter();
  const sp = useSearchParams();
  const { data: me } = useMe();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<string | undefined>(sp.get('grupo') ?? undefined);
  const [status, setStatus] = useState<string | undefined>();
  const [platform, setPlatform] = useState<string | undefined>();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(sp.get('novo') === '1');
  const [groupModal, setGroupModal] = useState<{ open: boolean; group: Group | null }>({ open: false, group: null });
  const [bulkModal, setBulkModal] = useState<'move' | 'tag' | null>(null);
  const [bulkValue, setBulkValue] = useState('');

  const { data, mutate, isLoading } = useDevices({ q: q || undefined, group, status, platform });
  const { data: groupsData, mutate: mutateGroups } = useGroups();
  const devices = useMemo(() => data?.devices ?? [], [data]);
  const groups = groupsData?.groups ?? [];
  const manage = me?.role === 'OWNER' || me?.role === 'ADMIN';

  useEffect(() => { try { const v = localStorage.getItem('ng.view'); if (v === 'list' || v === 'grid') setView(v); } catch { /* */ } }, []);
  const setViewP = (v: 'grid' | 'list') => { setView(v); try { localStorage.setItem('ng.view', v); } catch { /* */ } };

  // Atualiza miniaturas dos aparelhos online visíveis ao abrir a página.
  useEffect(() => {
    devices.filter((d) => d.online).slice(0, 40).forEach((d) => api(`/api/devices/${d.id}/thumbnail/refresh`, { method: 'POST' }).catch(() => {}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices.length]);

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const onPaired = useCallback((id: string) => { setAdding(false); mutate(); router.push(`/painel/aparelhos/${id}`); }, [mutate, router]);

  async function bulk(action: string, extra: Record<string, unknown> = {}) {
    try {
      const r = await api<{ done: number; total: number }>('/api/devices/bulk', { body: { ids: [...selected], action, ...extra } });
      toast.success(`${r.done} de ${r.total} aparelho(s)`);
      setSelected(new Set()); setBulkModal(null); mutate(); mutateGroups();
    } catch (e) { toast.error((e as Error).message); }
  }

  const online = devices.filter((d) => d.online).length;

  return (
    <>
      <PageHeader
        title="Aparelhos"
        desc={data ? <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1"><span>{devices.length} aparelho{devices.length === 1 ? '' : 's'}</span><span className="inline-flex items-center gap-1.5"><StatusDot online={online > 0} />{online} online</span><span>limite do plano: {data.limit >= 1000 ? 'ilimitado' : data.limit}</span></span> : 'Carregando…'}
        actions={manage && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Adicionar aparelho</Button>}
      />

      <div className="grid gap-6 xl:grid-cols-[230px_1fr]">
        {/* Grupos */}
        <aside className="min-w-0 space-y-1 xl:sticky xl:top-24 xl:self-start">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-fg-3">Grupos</span>
            {manage && <button onClick={() => setGroupModal({ open: true, group: null })} className="rounded-md p-1 text-fg-3 hover:bg-surface-2 hover:text-fg" title="Novo grupo"><FolderPlus className="h-4 w-4" /></button>}
          </div>
          <div className="flex gap-1 overflow-x-auto xl:flex-col">
            {[{ id: undefined, name: 'Todos', color: '' }, ...groups, { id: 'none', name: 'Sem grupo', color: '#3a4775' }].map((g) => (
              <div key={g.id ?? 'all'} className="group flex shrink-0 items-center">
                <button onClick={() => setGroup(g.id)}
                  className={cn('flex flex-1 items-center gap-2.5 whitespace-nowrap rounded-xl border px-3 py-2 text-sm transition', group === g.id ? 'border-line-2 bg-surface-2 text-fg shadow-[inset_0_1px_0_rgba(255,255,255,.05)]' : 'border-transparent text-fg-2 hover:bg-surface/70 hover:text-fg')}>
                  {g.color ? <span className="h-2.5 w-2.5 rounded-full shadow-[0_0_10px_currentColor]" style={{ background: g.color, color: g.color }} /> : <MonitorSmartphone className="h-4 w-4 text-fg-3" />}
                  <span className="truncate">{g.name}</span>
                  {'devices' in g && <span className="ml-auto rounded-md bg-surface-3/70 px-1.5 text-[11px] tabular-nums text-fg-3">{(g as Group).devices}</span>}
                </button>
                {manage && 'devices' in g && (
                  <button onClick={() => setGroupModal({ open: true, group: g as Group })} className="hidden rounded-md p-1 text-fg-3 hover:text-fg group-hover:block xl:block xl:opacity-0 xl:group-hover:opacity-100"><Pencil className="h-3.5 w-3.5" /></button>
                )}
              </div>
            ))}
          </div>
        </aside>

        <div className="min-w-0">
          {/* Filtros */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <SearchInput className="min-w-[220px] flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, modelo, IP ou tag…" />
            <Segmented value={status} onChange={setStatus} options={[
              { value: undefined, label: 'Todos' },
              { value: 'online', label: <><span className="h-1.5 w-1.5 rounded-full bg-ok" />Online</> },
              { value: 'offline', label: <><span className="h-1.5 w-1.5 rounded-full bg-fg-3" />Offline</> },
            ]} />
            <select value={platform ?? ''} onChange={(e) => setPlatform(e.target.value || undefined)} className="h-10 rounded-xl border border-line bg-bg-2/70 px-3 text-sm text-fg-2 outline-none transition hover:border-line-2 focus:border-brand">
              <option value="">Todas as plataformas</option>
              {Object.entries(PLATFORM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <Segmented value={view} onChange={setViewP} options={[
              { value: 'grid', label: <LayoutGrid className="h-4 w-4" />, title: 'Grade' },
              { value: 'list', label: <List className="h-4 w-4" />, title: 'Lista' },
            ]} className="[&_button]:px-2" />
          </div>

          {/* Barra de seleção */}
          {selected.size > 0 && (
            <div className="anim-pop sticky top-[76px] z-10 mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-brand/40 bg-surface-2/90 px-4 py-2.5 shadow-[0_20px_50px_-20px_rgba(10,92,255,.6)] backdrop-blur-xl">
              <span className="flex items-center gap-2 text-sm font-medium"><span className="grid h-6 min-w-6 place-items-center rounded-md bg-brand px-1.5 text-xs font-bold text-white">{selected.size}</span>selecionado{selected.size === 1 ? '' : 's'}</span>
              <div className="mx-2 h-5 w-px bg-line-2" />
              <Button size="sm" variant="ghost" onClick={() => bulk('command', { command: 'screenshot', params: { maxSide: 640 } })}><RefreshCw className="h-3.5 w-3.5" />Atualizar telas</Button>
              <Button size="sm" variant="ghost" onClick={() => confirm('Reiniciar os aparelhos selecionados?') && bulk('command', { command: 'reboot' })}><Power className="h-3.5 w-3.5" />Reiniciar</Button>
              {manage && <Button size="sm" variant="ghost" onClick={() => { setBulkValue(''); setBulkModal('move'); }}><FolderPlus className="h-3.5 w-3.5" />Mover</Button>}
              {manage && <Button size="sm" variant="ghost" onClick={() => { setBulkValue(''); setBulkModal('tag'); }}><Tag className="h-3.5 w-3.5" />Tag</Button>}
              <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setSelected(new Set(devices.map((d) => d.id)))}>Selecionar todos</Button>
              <button onClick={() => setSelected(new Set())} className="rounded-lg p-1.5 text-fg-3 hover:text-fg"><X className="h-4 w-4" /></button>
            </div>
          )}

          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton aspect-[4/3] rounded-2xl" />)}
            </div>
          ) : devices.length === 0 ? (
            <Card>
              <Empty icon={<MonitorSmartphone className="h-7 w-7" />}
                title={q || group || status || platform ? 'Nenhum aparelho encontrado' : 'Adicione seu primeiro aparelho'}
                desc={q || group || status || platform ? 'Tente outros filtros.' : 'Instale o app NodeGate na TV, celular ou PC e vincule com um código. Leva menos de um minuto.'}
                action={manage && !(q || group || status || platform) && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Adicionar aparelho</Button>} />
            </Card>
          ) : view === 'grid' ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {devices.map((d) => <DeviceCard key={d.id} d={d} selected={selected.has(d.id)} selecting={selected.size > 0} onSelect={() => toggle(d.id)} />)}
            </div>
          ) : (
            <Card className="overflow-hidden">
              <table className="data-table w-full text-sm">
                <thead className="border-b border-line bg-bg-2/50 text-left">
                  <tr>
                    <th className="w-10 px-4 py-3"><input type="checkbox" checked={selected.size === devices.length} onChange={(e) => setSelected(e.target.checked ? new Set(devices.map((d) => d.id)) : new Set())} className="accent-brand" /></th>
                    <th className="px-2 py-3">Aparelho</th>
                    <th className="hidden px-4 py-3 md:table-cell">Grupo</th>
                    <th className="hidden px-4 py-3 lg:table-cell">Sistema</th>
                    <th className="hidden px-4 py-3 lg:table-cell">IP</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="w-24 px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {devices.map((d) => (
                    <tr key={d.id}>
                      <td className="px-4 py-2.5"><input type="checkbox" checked={selected.has(d.id)} onChange={() => toggle(d.id)} className="accent-brand" /></td>
                      <td className="px-2 py-2.5">
                        <Link href={`/painel/aparelhos/${d.id}`} className="flex items-center gap-3">
                          <Thumb d={d} className="h-10 w-16 shrink-0 rounded-lg" />
                          <div className="min-w-0">
                            <div className="truncate font-medium hover:text-brand-400">{d.name}</div>
                            <div className="flex items-center gap-1.5 text-xs text-fg-3"><PlatformIcon p={d.platform} className="h-3 w-3" />{d.model ?? PLATFORM_LABEL[d.platform]}</div>
                          </div>
                        </Link>
                      </td>
                      <td className="hidden px-4 py-2.5 md:table-cell">{d.group ? <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: d.group.color }} />{d.group.name}</span> : <span className="text-fg-3">—</span>}</td>
                      <td className="hidden px-4 py-2.5 text-fg-2 lg:table-cell">{d.osVersion ?? '—'}</td>
                      <td className="hidden px-4 py-2.5 font-mono text-xs text-fg-2 lg:table-cell">{d.telemetry?.ipLocal ?? d.lastIp ?? '—'}</td>
                      <td className="px-4 py-2.5"><span className="inline-flex items-center gap-2"><StatusDot online={d.online} />{d.online ? 'Online' : <span className="text-fg-3">{timeAgo(d.lastSeenAt)}</span>}</span></td>
                      <td className="px-4 py-2.5 text-right">
                        {d.online ? <Button size="sm" href={`/painel/aparelhos/${d.id}/remoto`}><MonitorPlay className="h-3.5 w-3.5" />Acessar</Button>
                          : <Link href={`/painel/aparelhos/${d.id}`} className="text-fg-3 hover:text-fg"><MoreHorizontal className="ml-auto h-4 w-4" /></Link>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
          {data && data.devices.some((d) => d.tags.length) && (
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="text-xs text-fg-3">Tags:</span>
              {[...new Set(devices.flatMap((d) => d.tags))].map((t) => <button key={t} onClick={() => setQ(t)}><Badge>{t}</Badge></button>)}
            </div>
          )}
        </div>
      </div>

      <AddDeviceModal open={adding} onClose={() => setAdding(false)} onPaired={onPaired} />
      <GroupModal open={groupModal.open} group={groupModal.group} onClose={() => setGroupModal({ open: false, group: null })} onSaved={() => { mutateGroups(); mutate(); }} />
      <Modal open={bulkModal !== null} onClose={() => setBulkModal(null)} title={bulkModal === 'move' ? 'Mover para grupo' : 'Adicionar tag'}>
        <div className="space-y-4">
          {bulkModal === 'move' ? (
            <Select value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}>
              <option value="">Sem grupo</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </Select>
          ) : <Input autoFocus placeholder="Ex.: vitrine, 4k, recepção" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} />}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setBulkModal(null)}>Cancelar</Button>
            <Button onClick={() => bulkModal === 'move' ? bulk('move', { groupId: bulkValue || null }) : bulkValue && bulk('add_tag', { tag: bulkValue })}>Aplicar</Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

export default function Page() {
  return <Suspense><DevicesPage /></Suspense>;
}
