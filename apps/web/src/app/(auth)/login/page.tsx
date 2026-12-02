import type { Metadata } from 'next';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = {
  title: 'Entrar',
  description: 'Acesse o painel NodeGate e gerencie o acesso remoto da sua frota de dispositivos.',
  alternates: { canonical: '/login' },
  robots: { index: false },
};

export default function LoginPage() {
  return <LoginForm />;
}
