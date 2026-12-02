'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import { toast } from 'sonner';
import { api, fetcher } from '@/lib/api';
import { ROLE_LABEL } from '@/lib/format';
import { Button, Input, Spinner } from '@/components/ui';

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { data, error } = useSWR<{ email: string; role: string; orgName: string; hasAccount: boolean }>(`/api/invitations/${token}`, fetcher);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  if (error) return <p className="text-err">{(error as Error).message}</p>;
  if (!data) return <Spinner />;

  async function accept(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api(`/api/invitations/${token}/accept`, { body: data!.hasAccount ? {} : { name, password } });
      router.replace('/painel');
    } catch (err) { toast.error((err as Error).message); } finally { setLoading(false); }
  }

  return (
    <>
      <h1 className="font-display text-2xl font-semibold">Convite para {data.orgName}</h1>
      <p className="mt-1 text-sm text-fg-3">Você foi convidado como <b className="text-fg">{ROLE_LABEL[data.role]}</b> ({data.email}).</p>
      <form onSubmit={accept} className="mt-8 space-y-4">
        {!data.hasAccount && (
          <>
            <Input label="Seu nome" required value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="Crie uma senha" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          </>
        )}
        {data.hasAccount && <p className="text-sm text-fg-2">Entre com essa conta e depois clique em aceitar.</p>}
        <Button type="submit" className="w-full justify-center" loading={loading}>Aceitar convite</Button>
        {data.hasAccount && <Button variant="outline" className="w-full justify-center" href={`/login?next=/convite/${token}`}>Entrar</Button>}
      </form>
    </>
  );
}
