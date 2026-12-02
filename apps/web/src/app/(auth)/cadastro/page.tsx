import type { Metadata } from 'next';
import { RegisterForm } from './RegisterForm';

export const metadata: Metadata = {
  title: 'Criar conta — teste grátis por 5 dias',
  description: 'Crie sua conta NodeGate e comece a acessar e gerenciar sua frota de telas remotamente. 5 dias grátis, sem cartão.',
  alternates: { canonical: '/cadastro' },
};

export default function CadastroPage() {
  return <RegisterForm />;
}
