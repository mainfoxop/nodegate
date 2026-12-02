export function timeAgo(d?: string | Date | null): string {
  if (!d) return 'nunca';
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 10) return 'agora';
  if (s < 60) return `há ${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const dd = Math.round(h / 24);
  return dd < 30 ? `há ${dd} d` : new Date(d).toLocaleDateString('pt-BR');
}

export function duration(secs: number): string {
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60), h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}min` : `${m}min ${secs % 60}s`;
}

export function mb(v?: number | null): string {
  if (v == null) return '—';
  return v >= 1024 ? `${(v / 1024).toFixed(1)} GB` : `${Math.round(v)} MB`;
}

export function uptime(sec?: number | null): string {
  if (!sec) return '—';
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}min` : `${m}min`;
}

export const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const num = (n: number) => n.toLocaleString('pt-BR');
export const PLAN_LABEL: Record<string, string> = { trial: 'Teste grátis', solo: 'Solo', team: 'Team', pro: 'Pro', canceled: 'Cancelado', custom: 'Sob medida' };
export const dateTime = (d: string | Date) => new Date(d).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export const PLATFORM_LABEL: Record<string, string> = { ANDROID_TV: 'Android TV', ANDROID: 'Android', WINDOWS: 'Windows' };
export const ROLE_LABEL: Record<string, string> = { OWNER: 'Dono', ADMIN: 'Administrador', TECH: 'Técnico', VIEWER: 'Visualização' };

const ACTION_LABEL: Record<string, string> = {
  'remote.started': 'Sessão remota iniciada', 'remote.ended': 'Sessão remota encerrada', 'device.paired': 'Aparelho vinculado',
  'device.updated': 'Aparelho atualizado', 'device.removed': 'Aparelho removido', 'auth.login': 'Login', 'account.created': 'Conta criada',
  'group.created': 'Grupo criado', 'team.invited': 'Membro convidado', 'team.joined': 'Membro entrou', 'pairing.code_created': 'Código de vinculação gerado',
  'team.member_updated': 'Membro alterado', 'team.member_removed': 'Membro removido', 'auth.2fa_enabled': '2FA ativada', 'auth.2fa_disabled': '2FA desativada',
  'billing.checkout': 'Checkout iniciado',
  'admin.org_updated': 'Empresa alterada pela administração', 'admin.impersonated': 'Suporte entrou na conta', 'admin.impersonation_ended': 'Suporte saiu da conta',
  'admin.user_updated': 'Usuário alterado pela administração', 'admin.sessions_revoked': 'Sessões encerradas pela administração',
  'admin.device_disconnected': 'Aparelho desconectado pela administração', 'admin.device_removed': 'Aparelho removido pela administração',
  'admin.session_stopped': 'Sessão encerrada pela administração', 'admin.announcement_set': 'Aviso global publicado', 'admin.announcement_cleared': 'Aviso global removido',
};
export const actionLabel = (a: string) => ACTION_LABEL[a] ?? (a.startsWith('device.cmd.') ? `Comando: ${a.slice(11)}` : a);
