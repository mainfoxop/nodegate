'use client';
import { useState } from 'react';
import useSWR from 'swr';
import { Copy, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api, fetcher } from '@/lib/api';
import { useGroups, useMe } from '@/lib/hooks';
import { ROLE_LABEL, timeAgo } from '@/lib/format';
import { Avatar, Badge, Button, Card, CardHeader, Input, Modal, PageHeader, Progress, Select } from '@/components/ui';

interface Team {
  members: { id: string; role: string; groupIds: string[]; user: { id: string; name: string; email: string; lastLoginAt: string | null; totpEnabled: boolean } }[];
  invitations: { id: string; email: string; role: string; expiresAt: string }[];
  seatLimit: number;
}

const ROLE_DESC: Record<string, string> = {
  ADMIN: 'Gerencia aparelhos, grupos e equipe',
  TECH: 'Acessa e controla aparelhos',
  VIEWER: 'Apenas vê as telas, sem controlar',
};

export default function TeamPage() {
  const { data, mutate } = useSWR<Team>('/api/team', fetcher);
  const { data: me } = useMe();
  const { data: groups } = useGroups();
  const [invite, setInvite] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('TECH');
  const [link, setLink] = useState('');
  const manage = me?.role === 'OWNER' || me?.role === 'ADMIN';

  async function send(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await api<{ link: string }>('/api/team/invitations', { body: { email, role } });
      setLink(r.link); mutate();
    } catch (err) { toast.error((err as Error).message); }
  }

  return (
    <>
      <PageHeader eyebrow="Conta" title="Equipe" desc={data ? <span className="flex items-center gap-3">{data.members.length + data.invitations.length} de {data.seatLimit} lugares usados<Progress value={((data.members.length + data.invitations.length) / Math.max(1, data.seatLimit)) * 100} className="w-24" /></span> : ''}
        actions={manage && <Button onClick={() => { setInvite(true); setLink(''); setEmail(''); }}><UserPlus className="h-4 w-4" />Convidar</Button>} />
      <Card>
        <CardHeader title="Membros" icon={<Users className="h-4 w-4" />} />
        <div className="divide-y divide-line">
          {data?.members.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center gap-4 px-5 py-4 transition-colors hover:bg-surface-2/30">
              <Avatar name={m.user.name} className="h-10 w-10 text-sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-medium">{m.user.name}{m.user.totpEnabled && <span title="2FA ativo"><ShieldCheck className="h-4 w-4 text-ok" /></span>}</div>
                <div className="truncate text-xs text-fg-3" title={m.user.email}>{m.user.email}<span className="hidden sm:inline"> · último acesso {timeAgo(m.user.lastLoginAt)}</span></div>
                <div className="text-[11px] text-fg-3 sm:hidden">último acesso {timeAgo(m.user.lastLoginAt)}</div>
              </div>
              {manage && m.role !== 'OWNER' ? (
                <div className="flex items-center gap-2">
                  {groups && groups.groups.length > 0 && (
                    <select multiple={false} value={m.groupIds[0] ?? ''} title="Restringir a um grupo"
                      onChange={async (e) => { await api(`/api/team/members/${m.id}`, { method: 'PATCH', body: { groupIds: e.target.value ? [e.target.value] : [] } }); mutate(); toast.success('Acesso atualizado'); }}
                      className="h-9 rounded-lg border border-line bg-bg-2/70 px-2 text-xs outline-none transition hover:border-line-2 focus:border-brand">
                      <option value="">Todos os aparelhos</option>
                      {groups.groups.map((g) => <option key={g.id} value={g.id}>Só {g.name}</option>)}
                    </select>
                  )}
                  <select value={m.role} onChange={async (e) => { await api(`/api/team/members/${m.id}`, { method: 'PATCH', body: { role: e.target.value } }); mutate(); }}
                    className="h-9 rounded-lg border border-line bg-bg-2/70 px-2 text-xs outline-none transition hover:border-line-2 focus:border-brand">
                    {['ADMIN', 'TECH', 'VIEWER'].map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                  </select>
                  <Button size="icon" variant="ghost" onClick={async () => { if (confirm(`Remover ${m.user.name}?`)) { await api(`/api/team/members/${m.id}`, { method: 'DELETE' }); mutate(); } }}><Trash2 className="h-4 w-4 text-err" /></Button>
                </div>
              ) : <Badge tone={m.role === 'OWNER' ? 'brand' : 'neutral'}>{ROLE_LABEL[m.role]}</Badge>}
            </div>
          ))}
        </div>
      </Card>

      {data && data.invitations.length > 0 && (
        <Card className="mt-6">
          <CardHeader title="Convites pendentes" icon={<UserPlus className="h-4 w-4" />} />
          <div className="divide-y divide-line">
            {data.invitations.map((i) => (
              <div key={i.id} className="flex items-center justify-between px-5 py-3 text-sm">
                <span>{i.email} · <span className="text-fg-3">{ROLE_LABEL[i.role]}</span></span>
                {manage && <Button size="sm" variant="ghost" onClick={async () => { await api(`/api/team/invitations/${i.id}`, { method: 'DELETE' }); mutate(); }}>Cancelar</Button>}
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal open={invite} onClose={() => setInvite(false)} title="Convidar para a equipe">
        {link ? (
          <div className="space-y-4">
            <p className="text-sm text-fg-2">Envie este link para <b className="text-fg">{email}</b>. Ele vale por 7 dias.</p>
            <div className="flex gap-2">
              <input readOnly value={link} className="h-10 flex-1 rounded-xl border border-line-2 bg-bg-2 px-3 font-mono text-xs" />
              <Button onClick={() => { navigator.clipboard.writeText(link); toast.success('Link copiado'); }}><Copy className="h-4 w-4" /></Button>
            </div>
          </div>
        ) : (
          <form onSubmit={send} className="space-y-4">
            <Input label="E-mail" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
            <Select label="Papel" value={role} onChange={(e) => setRole(e.target.value)}>
              {['ADMIN', 'TECH', 'VIEWER'].map((r) => <option key={r} value={r}>{ROLE_LABEL[r]} — {ROLE_DESC[r]}</option>)}
            </Select>
            <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={() => setInvite(false)}>Cancelar</Button><Button type="submit">Gerar convite</Button></div>
          </form>
        )}
      </Modal>
    </>
  );
}
