/** Planos exibidos no site e no painel. O preço cobrado vem do Stripe (price IDs na API). */

export type Plan = {
  id: string;
  name: string;
  price: number;        // mensal
  annual: number;       // por mês, cobrado anualmente (~20% off)
  seats: number;        // técnicos / membros da equipe
  connections: number;  // acessos simultâneos (aparelhos acessados ao mesmo tempo)
  devices: number;      // aparelhos configurados no painel
  highlight?: boolean;
  tagline?: string;
  features: readonly string[];
};

/**
 * Sistema único de precificação — cobrança por técnico e acessos simultâneos.
 * Ideal para assistências, software houses, ERPs, automação, TI e provedores que acessam
 * a qualquer hora, com um limite de aparelhos vinculados ao painel.
 */
export const PLANS: readonly Plan[] = [
  {
    id: 'solo', name: 'Solo', price: 59, annual: 47, seats: 1, connections: 1, devices: 10, highlight: false,
    tagline: 'Para o técnico autônomo.',
    features: ['Acesso não assistido com senha', 'Aparelhos atendidos sem licença', 'Gravação e captura de tela', 'Histórico de 30 dias'],
  },
  {
    id: 'team', name: 'Team', price: 149, annual: 119, seats: 5, connections: 2, devices: 50, highlight: true,
    tagline: 'Para a equipe de suporte.',
    features: ['Tudo do Solo', 'Equipe com permissões por grupo', 'Usuários observadores para clientes', 'Histórico de 90 dias'],
  },
  {
    id: 'pro', name: 'Pro', price: 299, annual: 239, seats: 15, connections: 5, devices: 200, highlight: false,
    tagline: 'Para a operação de suporte em escala.',
    features: ['Tudo do Team', 'Relatórios e auditoria completa', 'Histórico de 1 ano', 'Suporte prioritário'],
  },
];

/** Plano sob consulta para grandes operações. */
export const ENTERPRISE = {
  id: 'enterprise', name: 'Enterprise',
  tagline: 'Para grandes operações e necessidades específicas.',
  features: ['Técnicos, acessos e aparelhos sob medida', 'SSO / SAML e provisionamento', 'Gerente de conta dedicado', 'SLA e implantação assistida', 'Faturamento por contrato'],
} as const;
