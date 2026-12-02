'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import useSWR from 'swr';
import { toast } from 'sonner';
import { KeyRound, LogOut, MoreHorizontal, ShieldAlert, ShieldCheck, ShieldOff, Trash2, UserCog, Users } from 'lucide-react';
import { api, fetcher } from '@/lib/api';
import { qs, type AdminUser } from '@/lib/admin';
import { dateTime, num, ROLE_LABEL, timeAgo } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { Avatar, Badge, Button, Card, Empty, Input, Modal, PageHeader, PasswordInput, SearchInput, Segmented } from '@/components/ui';
import { Confirm, Pager, PlanBadge, Skeleton, Th } from '@/components/admin/common';

const TAKE = 30;

export default function UsersPage() {
  const sp = useSearchParams();
  const { data: me } = useMe();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const [dq, setDq] = useState(q);
  const [admins, setAdmins] = useState('');
  const [skip, setSkip] = useState(0);
  const [edit, setEdit] = useState<AdminUser | null>(null);
  const [form, setForm] = useState({ name: '', email: '', newPassword: '' });
  const [confirm, setConfirm] = useState<{ kind: 'delete' | 'revoke' | 'admin' | '2fa'; u: AdminUser } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => { setDq(q); setSkip(0); }, 250); return () => clearTimeout(t); }, [q]);

  const { data, mutate } = useSWR<{ total: number; users: AdminUser[] }>(`/api/admin/users${qs({ q: dq, admins: admins === '1', take: TAKE, skip })}`, fetcher, { keepPreviousData: true });

  const patch = async (u: AdminUser, body: Record<string, unknown>, ok: string) => {
    try { await api(`/api/admin/users/${u.id}`, { method: 'PATCH', body }); toast.success(ok); mutate(); }
    catch (e) { toast.error((e as Error).message); throw e; }
  };

  return (
    <>
      <PageHeader eyebrow="Plataforma" title="Usuários" desc={data ? `${num(data.total)} conta${data.total === 1 ? '' : 's'}` : 'Todas as contas da plataforma'} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput data-admin-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, e-mail ou id…" className="w-full sm:w-80" />
        <Segmented value={admins} onChange={(v) => { setAdmins(v); setSkip(0); }} options={[{ value: '', label: 'Todos' }, { value: '1', label: <><ShieldAlert className="h-3.5 w-3.5" />Super admins</> }]} />
      </div>

      <Card className="overflow-visible">
        {!data ? <Skeleton /> : !data.users.length ? <Empty icon={<Users className="h-7 w-7" />} title="Nenhum usuário" /> : (
          <>
            <div className="overflow-x-auto rounded-t-2xl"><table className="data-table w-full text-sm">
              <thead className="border-b border-line bg-bg-2/50"><tr><Th className="pl-5">Usuário</Th><Th>Empresas</Th><Th>Segurança</Th><Th>Último login</Th><Th>Criado</Th><Th /></tr></thead>
              <tbody className="divide-y divide-line/70">
                {data.users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 pl-5">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.name} className={u.isPlatformAdmin ? 'ring-warn/50' : 'ring-0 ring-offset-0'} />
                        <div className="min-w-0"><div className="flex items-center gap-2"><span className="truncate font-medium">{u.name}</span>{u.isPlatformAdmin && <Badge tone="warn">Super admin</Badge>}{u.id === me?.user.id && <Badge tone="brand">você</Badge>}</div><div className="truncate text-xs text-fg-3">{u.email}</div></div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.orgs.map((o) => <Link key={o.id} href={`/admin/empresas/${o.id}`} className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-2/50 px-2 py-0.5 text-xs transition hover:border-brand/50"><span className="max-w-[160px] truncate">{o.name}</span><span className="text-fg-3">{ROLE_LABEL[o.role]}</span><PlanBadge plan={o.plan} /></Link>)}
                        {!u.orgs.length && <span className="text-xs text-fg-3">sem empresa</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3"><div className="flex items-center gap-2 text-xs">{u.totpEnabled ? <Badge tone="ok"><ShieldCheck className="h-3 w-3" />2FA</Badge> : <span className="text-fg-3">sem 2FA</span>}<span className="text-fg-3">· {u.sessions} sessão(ões)</span></div></td>
                    <td className="px-4 py-3 text-fg-2">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : <span className="text-fg-3">nunca</span>}</td>
                    <td className="px-4 py-3 text-fg-2">{dateTime(u.createdAt)}</td>
                    <td className="relative px-3 py-3 text-right">
                      <Button variant="ghost" size="icon" aria-label="Ações" onClick={() => setMenu(menu === u.id ? null : u.id)}><MoreHorizontal className="h-4 w-4" /></Button>
                      {menu === u.id && (
                        <>
                          <div className="fixed inset-0 z-10" onClick={() => setMenu(null)} />
                          <div className="anim-pop absolute right-3 top-12 z-20 w-60 overflow-hidden rounded-xl border border-line-2 bg-surface p-1 text-left shadow-2xl">
                            <button onClick={() => { setMenu(null); setEdit(u); setForm({ name: u.name, email: u.email, newPassword: '' }); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"><UserCog className="h-4 w-4 text-fg-3" />Editar / nova senha</button>
                            <button onClick={() => { setMenu(null); setConfirm({ kind: 'revoke', u }); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"><LogOut className="h-4 w-4 text-fg-3" />Encerrar sessões</button>
                            {u.totpEnabled && <button onClick={() => { setMenu(null); setConfirm({ kind: '2fa', u }); }} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"><ShieldOff className="h-4 w-4 text-fg-3" />Desativar 2FA</button>}
                            <button onClick={() => { setMenu(null); setConfirm({ kind: 'admin', u }); }} disabled={u.id === me?.user.id && u.isPlatformAdmin} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-surface-2 disabled:opacity-40"><ShieldAlert className="h-4 w-4 text-warn" />{u.isPlatformAdmin ? 'Remover super admin' : 'Tornar super admin'}</button>
                            <div className="my-1 h-px bg-line" />
                            <button onClick={() => { setMenu(null); setConfirm({ kind: 'delete', u }); }} disabled={u.id === me?.user.id} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-err hover:bg-err/10 disabled:opacity-40"><Trash2 className="h-4 w-4" />Apagar usuário</button>
                          </div>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
            <Pager total={data.total} skip={skip} take={TAKE} onChange={setSkip} />
          </>
        )}
      </Card>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Editar ${edit?.name ?? ''}`}>
        <form className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          if (!edit) return;
          const body: Record<string, unknown> = {};
          if (form.name !== edit.name) body.name = form.name;
          if (form.email !== edit.email) body.email = form.email;
          if (form.newPassword) body.newPassword = form.newPassword;
          if (!Object.keys(body).length) return setEdit(null);
          await patch(edit, body, form.newPassword ? 'Senha redefinida e sessões encerradas' : 'Salvo').then(() => setEdit(null)).catch(() => {});
        }}>
          <Input label="Nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <Input label="E-mail" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <PasswordInput label="Nova senha" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} minLength={8} placeholder="Deixe vazio para manter" hint="Ao redefinir, todas as sessões do usuário são encerradas. Combine a senha com ele por um canal seguro." />
          <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button><Button type="submit"><KeyRound className="h-4 w-4" />Salvar</Button></div>
        </form>
      </Modal>

      <Confirm open={confirm?.kind === 'revoke'} onClose={() => setConfirm(null)} danger={false} title="Encerrar sessões" confirmText="Encerrar"
        desc={<>Todas as sessões abertas de <b>{confirm?.u.name}</b> são encerradas. Ele precisa entrar de novo.</>}
        onConfirm={async () => { const r = await api<{ revoked: number }>(`/api/admin/users/${confirm!.u.id}/revoke-sessions`, { method: 'POST' }); toast.success(`${r.revoked} sessão(ões) encerrada(s)`); mutate(); }} />
      <Confirm open={confirm?.kind === '2fa'} onClose={() => setConfirm(null)} title="Desativar verificação em duas etapas" confirmText="Desativar"
        desc={<>Use só quando <b>{confirm?.u.name}</b> perdeu o autenticador e você confirmou a identidade dele. As sessões são encerradas.</>}
        onConfirm={() => patch(confirm!.u, { disable2fa: true }, '2FA desativada')} />
      <Confirm open={confirm?.kind === 'admin'} onClose={() => setConfirm(null)} danger={!confirm?.u.isPlatformAdmin} title={confirm?.u.isPlatformAdmin ? 'Remover super admin' : 'Tornar super admin'} confirmText="Confirmar"
        desc={confirm?.u.isPlatformAdmin ? <><b>{confirm.u.name}</b> perde o acesso a esta administração.</> : <><b>{confirm?.u.name}</b> passa a ver e alterar todas as empresas, usuários e aparelhos da plataforma.</>}
        onConfirm={() => patch(confirm!.u, { isPlatformAdmin: !confirm!.u.isPlatformAdmin }, 'Permissão alterada')} />
      <Confirm open={confirm?.kind === 'delete'} onClose={() => setConfirm(null)} title="Apagar usuário" word="APAGAR" confirmText="Apagar"
        desc={<>Apaga a conta <b>{confirm?.u.email}</b>. Se for dono de uma empresa com outros membros, a posse passa ao membro mais antigo. Se for o único membro, apague a empresa.</>}
        onConfirm={async () => { try { await api(`/api/admin/users/${confirm!.u.id}`, { method: 'DELETE' }); toast.success('Usuário apagado'); mutate(); } catch (e) { toast.error((e as Error).message); throw e; } }} />
    </>
  );
}
