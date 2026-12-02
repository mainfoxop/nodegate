'use client';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Building2, KeyRound, ShieldCheck, User } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useMe } from '@/lib/hooks';
import { Badge, Button, Card, CardHeader, Input, PageHeader } from '@/components/ui';

export default function SettingsPage() {
  const { data: me, mutate } = useMe();
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [totp, setTotp] = useState<{ secret: string; otpauth: string } | null>(null);
  const [code, setCode] = useState('');
  useEffect(() => { if (me) { setName(me.user.name); setOrg(me.org.name); } }, [me]);
  const manage = me?.role === 'OWNER' || me?.role === 'ADMIN';

  const save = (fn: () => Promise<unknown>, ok = 'Salvo') => fn().then(() => { toast.success(ok); mutate(); }).catch((e) => toast.error(e.message));

  return (
    <>
      <PageHeader eyebrow="Conta" title="Configurações" desc="Perfil, empresa e segurança de acesso" />
      <div className="grid max-w-4xl gap-6">
        <Card>
          <CardHeader title="Perfil" icon={<User className="h-4 w-4" />} />
          <form className="flex flex-wrap items-end gap-3 p-5" onSubmit={(e) => { e.preventDefault(); save(() => api('/api/me', { method: 'PATCH', body: { name } })); }}>
            <div className="min-w-[240px] flex-1"><Input label="Nome" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="min-w-[240px] flex-1"><Input label="E-mail" value={me?.user.email ?? ''} disabled /></div>
            <Button type="submit">Salvar</Button>
          </form>
        </Card>

        {manage && (
          <Card>
            <CardHeader title="Empresa" icon={<Building2 className="h-4 w-4" />} />
            <form className="flex items-end gap-3 p-5" onSubmit={(e) => { e.preventDefault(); save(() => api('/api/org', { method: 'PATCH', body: { name: org } })); }}>
              <div className="flex-1"><Input label="Nome da empresa" value={org} onChange={(e) => setOrg(e.target.value)} /></div>
              <Button type="submit">Salvar</Button>
            </form>
          </Card>
        )}

        <Card>
          <CardHeader title="Senha" icon={<KeyRound className="h-4 w-4" />} desc="Ao trocar, as outras sessões abertas são encerradas" />
          <form className="flex flex-wrap items-end gap-3 p-5" onSubmit={(e) => { e.preventDefault(); save(() => api('/api/me', { method: 'PATCH', body: pw }), 'Senha alterada').then(() => setPw({ currentPassword: '', newPassword: '' })); }}>
            <div className="min-w-[200px] flex-1"><Input label="Senha atual" type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></div>
            <div className="min-w-[200px] flex-1"><Input label="Nova senha" type="password" minLength={8} value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required /></div>
            <Button type="submit">Alterar senha</Button>
          </form>
        </Card>

        <Card>
          <CardHeader title="Verificação em duas etapas" icon={<ShieldCheck className="h-4 w-4" />}
            desc="Exige um código do app autenticador (Google Authenticator, Authy…) ao entrar"
            action={me?.user.totpEnabled ? <Badge tone="ok">Ativa</Badge> : <Badge tone="warn">Desativada</Badge>} />
          <div className="p-5">
            {me?.user.totpEnabled ? (
              <form className="flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); save(() => api('/api/me/2fa/disable', { body: { code } }), '2FA desativada').then(() => setCode('')); }}>
                <div className="w-48"><Input label="Código atual" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} /></div>
                <Button variant="danger" type="submit">Desativar</Button>
              </form>
            ) : totp ? (
              <div className="flex flex-wrap items-start gap-6">
                <div className="rounded-2xl bg-white p-3"><QRCodeSVG value={totp.otpauth} size={160} /></div>
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(() => api('/api/me/2fa/enable', { body: { code } }), '2FA ativada').then(() => { setTotp(null); setCode(''); }); }}>
                  <p className="max-w-xs text-sm text-fg-2">Escaneie o QR no app autenticador e digite o código gerado.</p>
                  <p className="font-mono text-xs text-fg-3">Chave: {totp.secret}</p>
                  <div className="w-48"><Input label="Código" inputMode="numeric" autoFocus value={code} onChange={(e) => setCode(e.target.value)} /></div>
                  <Button type="submit">Confirmar e ativar</Button>
                </form>
              </div>
            ) : <Button variant="outline" onClick={async () => setTotp(await api('/api/me/2fa/setup', { method: 'POST' }))}>Configurar</Button>}
          </div>
        </Card>
      </div>
    </>
  );
}
