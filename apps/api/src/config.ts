function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  relaySecret: req('RELAY_SECRET'),
  relayPublicUrl: req('RELAY_PUBLIC_URL', 'wss://relay.nodegate.com.br').replace(/\/+$/, ''),
  publicApiUrl: req('PUBLIC_API_URL', 'https://app.nodegate.com.br').replace(/\/+$/, ''),
  appUrl: req('APP_URL', 'https://app.nodegate.com.br').replace(/\/+$/, ''),
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,
  secureCookies: process.env.NODE_ENV === 'production',
  dataDir: process.env.DATA_DIR || './data',
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  /** Relay na rede interna do Docker (lista de salas vivas para o limite de acessos simultâneos). */
  relayInternalUrl: (process.env.RELAY_INTERNAL_URL || 'http://relay:8795').replace(/\/+$/, ''),
  /** Webhook de conversão (cadastro/venda) para CRM/marketing. Vazio = não avisa. */
  conversionWebhookUrl: process.env.CONVERSION_WEBHOOK_URL || '',
  /** E-mails que viram super admin da plataforma na subida (só promove, nunca rebaixa). */
  platformAdminEmails: (process.env.PLATFORM_ADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean),
  /**
   * Licenças do app Android. 'selfhosted' (padrão): todo aparelho Android precisa de uma licença
   * válida para parear. 'cloud': nuvem NodeGate — a assinatura do plano cobre os aparelhos.
   */
  licenseMode: (process.env.LICENSE_MODE === 'cloud' ? 'cloud' : 'selfhosted') as 'cloud' | 'selfhosted',
  sessionDays: 30,
  trialDays: 5,
};

/** Hosts do relay aceitos pelos agentes (eles recusam remote_start para outros hosts). */
export const relayHost = new URL(config.relayPublicUrl.replace(/^ws/, 'http')).host;
