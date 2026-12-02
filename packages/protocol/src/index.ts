/**
 * Protocolo NodeGate — compartilhado entre API, relay, painel e (espelhado) nos agentes.
 *
 * Dois canais:
 *  1. Gateway (agente ⇄ API, WebSocket persistente, JSON): presença, telemetria, comandos.
 *  2. Relay (agente ⇄ visualizadores, por sessão): vídeo binário + controle JSON.
 */
export const PROTOCOL_VERSION = 1;

// ───────────────────────── Relay: frames binários (1º byte) ─────────────────────────
export const FRAME_H264_KEY = 0x02; // SPS/PPS + IDR, autossuficiente
export const FRAME_H264_DELTA = 0x03; // P-frame, depende dos anteriores
export const FRAME_JPEG = 0xff; // quadro JPEG completo, sem prefixo (0xFF é o marcador SOI do próprio JPEG)
/** Visualizador → aparelho: pedaço de arquivo. [0x10][id uint32 BE][dados] — em ordem, após file_begin. */
export const FRAME_FILE_CHUNK = 0x10;
export const FILE_CHUNK_MAX = 256 * 1024;

export type RelayRole = 'device' | 'viewer';

/** Assinatura do ticket do relay: hmac_sha256(secret, `${role}|${sid}|${deviceId}|${exp}`) */
export const ticketPayload = (role: RelayRole, sid: string, deviceId: string, exp: number) =>
  `${role}|${sid}|${deviceId}|${exp}`;

export type Platform = 'ANDROID_TV' | 'ANDROID' | 'WINDOWS';

// ───────────── Relay: mensagens JSON visualizador → aparelho ─────────────
export type Key =
  | 'up' | 'down' | 'left' | 'right' | 'ok'
  | 'home' | 'back' | 'recents' | 'menu' | 'power'
  | 'vol_up' | 'vol_down' | 'mute' | 'play_pause';

export type ViewerCmd =
  | { a: 'tap'; x: number; y: number }
  | { a: 'long'; x: number; y: number }
  | { a: 'swipe'; x1: number; y1: number; x2: number; y2: number; ms: number }
  | { a: 'key'; k: Key }
  | { a: 'text'; v: string }
  | { a: 'char'; c: string }
  | { a: 'enter' } | { a: 'del' } | { a: 'back' } | { a: 'home' } | { a: 'recents' } | { a: 'notifications' }
  // Desktop (Windows): mouse/teclado completos
  | { a: 'mmove'; x: number; y: number }
  | { a: 'mdown' | 'mup'; x: number; y: number; b: 0 | 1 | 2 }
  | { a: 'wheel'; x: number; y: number; dy: number; dx?: number }
  | { a: 'kdown' | 'kup'; code: string; key: string }
  | { a: 'combo'; keys: string[] } // ex.: ['Control','Alt','Delete']
  | { a: 'monitor'; i: number };

export interface QualityMsg {
  t: 'quality';
  codec: 'h264' | 'jpeg';
  auto: boolean;
  kbps: number;
  lado: number; // maior lado em px
  fps: number;
  q: number; // qualidade JPEG
  /** true = o painel desenha o cursor (Windows envia cursor/cursor_shape e tira o cursor do vídeo) */
  cursor?: boolean;
}

export type ViewerToDevice =
  | ({ t: 'cmd' } & ViewerCmd)
  | QualityMsg
  | { t: 'keyframe' }
  | { t: 'stop' }
  | { t: 'clipboard'; v: string }
  // Envio de arquivo (Windows): file_begin → pedaços binários FRAME_FILE_CHUNK → file_end
  | { t: 'file_begin'; id: number; name: string; size: number }
  | { t: 'file_end'; id: number }
  | { t: 'file_cancel'; id: number }
  | { t: 'file_reveal'; id: number }; // abre o Explorer no arquivo recebido

// ───────────── Relay: mensagens JSON aparelho → visualizador ─────────────
export type DeviceToViewer =
  | { t: 'state'; state?: string; w?: number; h?: number; a11y?: boolean; root?: boolean; codec?: string; monitors?: { i: number; w: number; h: number; primary?: boolean }[] }
  | { t: 'net'; modo: 'h264' | 'jpeg'; kbps: number; fps: number; fila?: number; descartados?: number }
  | { t: 'clipboard'; v: string }
  // Cursor do Windows: posição normalizada no monitor transmitido; forma em PNG (base64), enviada uma vez por id
  | { t: 'cursor'; x: number; y: number; v: boolean; id?: string | null }
  | { t: 'cursor_shape'; id: string; png: string; hx: number; hy: number }
  // Envio de arquivo: confirmação do que já foi gravado, conclusão (caminho no PC) ou erro
  | { t: 'file_ack'; id: number; got: number }
  | { t: 'file_done'; id: number; name: string; path: string }
  | { t: 'file_error'; id: number; error: string };

/** Mensagens geradas pelo próprio relay. */
export type RelayToViewer =
  | { t: 'device_online' } | { t: 'device_waiting' } | { t: 'device_offline' }
  | { t: 'viewers'; n: number };

// ───────────────────────── Gateway (agente ⇄ API) ─────────────────────────
export interface DeviceInfo {
  platform: Platform;
  manufacturer?: string;
  model?: string;
  osVersion?: string;
  sdk?: number;
  agentVersion: string;
  hostname?: string;
  screen?: { w: number; h: number; dpi?: number };
  root?: boolean;
  a11y?: boolean;
  /** Controle de acesso configurado no próprio aparelho */
  access?: AccessState;
  /** App Android: licença (token assinado pela nuvem NodeGate) e impressão digital do aparelho */
  license?: { token?: string; fp?: string; key?: string };
}

/** Como o aparelho libera uma sessão remota (configurado no agente, não no painel). */
export interface AccessState {
  /** há uma senha permanente definida: acesso não assistido mediante senha */
  password: boolean;
  /** sem senha válida, o aparelho mostra Aceitar/Recusar na tela */
  consent: boolean;
}

export interface Telemetry {
  battery?: { level: number; charging: boolean };
  ramTotalMb?: number;
  ramFreeMb?: number;
  storageTotalMb?: number;
  storageFreeMb?: number;
  cpuPct?: number;
  tempC?: number;
  uptimeSec?: number;
  ipLocal?: string;
  network?: string; // wifi / ethernet / mobile
  wifiSignal?: number; // 0-100
  foregroundApp?: string;
  screenOn?: boolean;
}

export type AgentToServer =
  | { t: 'hello'; info: DeviceInfo; protocol: number }
  | { t: 'telemetry'; data: Telemetry }
  | { t: 'resp'; id: string; ok: boolean; data?: unknown; error?: string; code?: string }
  | { t: 'event'; ev: string; data?: unknown }
  | { t: 'support_code_accept'; code: string; accepted: boolean };

/** Estado de autorização de uma sessão, informado pelo agente (evento ev='remote_auth'). */
export type RemoteAuthStatus =
  | 'ok' // autorizado, transmitindo
  | 'password' // precisa de senha permanente (nenhuma/errada e sem consentimento na tela)
  | 'prompt' // aguardando Aceitar/Recusar (ou código) na tela do aparelho
  | 'denied' // recusado na tela ou tempo esgotado
  | 'blocked' // o usuário bloqueou todos os acessos no app do computador
  | 'locked'; // muitas senhas erradas: acesso por senha travado por alguns minutos
export interface RemoteAuthEvent { sid: string; status: RemoteAuthStatus }

/** Comandos que a API envia ao agente (resposta via {t:'resp', id}). */
export type AgentCommandName =
  | 'remote_start' // {relayUrl, sid, exp, sig, viewer?:{name,email}, auth?:{password?,otp?}}
  | 'remote_stop' // {sid}
  | 'screenshot' // agente faz upload em /agent/v1/thumbnail
  | 'reboot'
  | 'screen_on' | 'screen_off'
  | 'set_volume' // {percent}
  | 'open_app' // {package}
  | 'stop_app' // {package}
  | 'list_apps'
  | 'install_apk' // {url}
  | 'uninstall_app' // {package}
  | 'list_files' // {path} — só nas pastas liberadas no app do computador
  | 'delete_file' // {path} — se o app permitir excluir
  | 'open_file' // {path} — abre/instala um arquivo das pastas liberadas (permissão de programas)
  | 'shell' // {cmd, timeoutMs}
  | 'message' // {title, text, seconds}
  | 'get_info'
  | 'enable_control'
  | 'update_agent'; // {url}

export type ServerToAgent =
  | { t: 'welcome'; deviceId: string; name: string; serverTime: number; telemetryIntervalSec: number; settings: AgentSettings }
  | { t: 'cmd'; id: string; name: AgentCommandName; params?: Record<string, unknown> }
  | { t: 'settings'; settings: AgentSettings }
  | { t: 'unpaired' };

export interface AgentSettings {
  showSessionBanner: boolean;
  allowedRelayHosts: string[];
}

export const ROLES = ['OWNER', 'ADMIN', 'TECH', 'VIEWER'] as const;
export type Role = (typeof ROLES)[number];

/** Pode controlar (não só ver)? */
export const canControl = (r: Role) => r !== 'VIEWER';
/** Pode administrar aparelhos/equipe? */
export const canManage = (r: Role) => r === 'OWNER' || r === 'ADMIN';
