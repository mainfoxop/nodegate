'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button, Input, PasswordInput } from '@/components/ui';

const PERKS = ['5 dias grátis', 'Sem cartão de crédito', 'Cancele quando quiser'];

/**
 * Código do link que a nossa equipe/IA mandou (`/cadastro?ref=...`). Fica guardado 30 dias no
 * navegador, para valer mesmo se a pessoa sair e voltar depois; vai junto no cadastro.
 */
const REF_KEY = 'ng_ref';
function lerRef(): string | undefined {
  try {
    const daUrl = new URLSearchParams(window.location.search).get('ref');
    if (daUrl && /^[a-z0-9]{1,40}$/i.test(daUrl)) {
      localStorage.setItem(REF_KEY, JSON.stringify({ v: daUrl, ate: Date.now() + 30 * 86400_000 }));
      return daUrl;
    }
    const salvo = JSON.parse(localStorage.getItem(REF_KEY) || 'null');
    return salvo && salvo.ate > Date.now() ? String(salvo.v) : undefined;
  } catch {
    return undefined;
  }
}

export function RegisterForm() {
  const router = useRouter();
  const [f, setF] = useState({ name: '', company: '', email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [ref, setRef] = useState<string | undefined>();
  useEffect(() => { setRef(lerRef()); }, []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api('/api/auth/register', { body: ref ? { ...f, ref } : f });
      try { localStorage.removeItem(REF_KEY); } catch { /* sem armazenamento */ }
      router.replace('/painel/aparelhos?novo=1');
    } catch (err) { toast.error((err as Error).message); } finally { setLoading(false); }
  }

  return (
    <div>
      <div className="rise" style={{ animationDelay: '40ms' }}>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Crie sua conta</h1>
        <p className="mt-1 text-sm text-fg-3">Comece a acessar sua frota remotamente em menos de 2 minutos.</p>
      </div>
      <div className="rise mt-5 flex flex-wrap gap-x-4 gap-y-1.5" style={{ animationDelay: '90ms' }}>
        {PERKS.map((p) => (
          <span key={p} className="inline-flex items-center gap-1.5 text-xs text-fg-2"><Check className="h-3.5 w-3.5 text-ok" />{p}</span>
        ))}
      </div>
      <form onSubmit={submit} className="rise mt-7 space-y-4" style={{ animationDelay: '150ms' }}>
        <Input label="Seu nome" required value={f.name} onChange={set('name')} autoComplete="name" placeholder="Maria Silva" />
        <Input label="Empresa" required value={f.company} onChange={set('company')} autoComplete="organization" placeholder="Minha Empresa" />
        <Input label="E-mail" type="email" required value={f.email} onChange={set('email')} autoComplete="email" placeholder="voce@empresa.com.br" />
        <PasswordInput label="Senha" required minLength={8} hint="Mínimo de 8 caracteres" value={f.password} onChange={set('password')} autoComplete="new-password" placeholder="Crie uma senha forte" />
        <Button type="submit" size="lg" className="w-full justify-center" loading={loading}>Começar teste grátis</Button>
      </form>
      <p className="rise mt-6 text-center text-sm text-fg-3" style={{ animationDelay: '220ms' }}>
        Já tem conta? <Link href="/login" className="font-medium text-brand-400 hover:underline">Entrar</Link>
      </p>
      <p className="rise mt-4 text-center text-[11px] leading-relaxed text-fg-3" style={{ animationDelay: '260ms' }}>
        Ao criar a conta, você concorda com os <Link href="/termos" className="underline hover:text-fg-2">Termos de uso</Link> e a{' '}
        <Link href="/privacidade" className="underline hover:text-fg-2">Política de privacidade</Link>.
      </p>
    </div>
  );
}
