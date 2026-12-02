'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError } from '@/lib/api';
import { Button, Input, PasswordInput } from '@/components/ui';

function Form() {
  const router = useRouter();
  const next = useSearchParams().get('next') || '/painel';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api('/api/auth/login', { body: { email, password, totp: totp || undefined } });
      router.replace(next.startsWith('/') ? next : '/painel');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'totp_required') { setNeedTotp(true); toast.info('Digite o código do seu autenticador.'); }
      else toast.error((err as Error).message);
    } finally { setLoading(false); }
  }

  return (
    <div>
      <div className="rise" style={{ animationDelay: '40ms' }}>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Entrar</h1>
        <p className="mt-1 text-sm text-fg-3">Bem-vindo de volta. Acesse o painel da sua frota.</p>
      </div>
      <form onSubmit={submit} className="rise mt-8 space-y-4" style={{ animationDelay: '120ms' }}>
        <Input label="E-mail" type="email" autoComplete="email" required placeholder="voce@empresa.com.br" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PasswordInput label="Senha" autoComplete="current-password" required placeholder="Sua senha" value={password} onChange={(e) => setPassword(e.target.value)} />
        {needTotp && <Input label="Código do autenticador" inputMode="numeric" autoFocus placeholder="000000" value={totp} onChange={(e) => setTotp(e.target.value)} />}
        <Button type="submit" size="lg" className="w-full justify-center" loading={loading}>Entrar</Button>
      </form>
      <div className="rise mt-5 flex items-center justify-center gap-1.5 text-xs text-fg-3" style={{ animationDelay: '200ms' }}>
        <ShieldCheck className="h-3.5 w-3.5 text-ok" />Conexão criptografada · 2FA disponível
      </div>
      <p className="rise mt-6 text-center text-sm text-fg-3" style={{ animationDelay: '240ms' }}>
        Não tem conta? <Link href="/cadastro" className="font-medium text-brand-400 hover:underline">Teste grátis por 5 dias</Link>
      </p>
    </div>
  );
}

export function LoginForm() {
  return <Suspense><Form /></Suspense>;
}
