/**
 * Tokens de licença do app Android NodeGate.
 *
 * As licenças são vendidas e assinadas pela nuvem NodeGate (chave privada ECDSA P-256 que só
 * existe lá). Qualquer servidor — inclusive os instalados por conta própria — confere a
 * assinatura com a chave PÚBLICA abaixo, sem precisar falar com a nuvem.
 *
 * Formato: base64url(JSON do payload) + "." + base64url(assinatura DER SHA256withECDSA)
 */
import crypto from 'node:crypto';

export const LICENSE_PUBLIC_KEY_B64 =
  'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEBr/mk+OlI23mUBd+X7PY2kOdLCJ4hyP05HwOoEFgPBOr32ZvtVpvgGBfh8yX9xO2WhsAs6akHGLNtI3baAJ5VQ==';

export interface LicensePayload {
  v: 1;
  /** id da licença */
  lid: string;
  /** chave exibida (NGA-…) */
  k: string;
  /** impressão digital do aparelho vinculado */
  fp: string;
  /** updatesUntil (ms): builds do app posteriores não são cobertos */
  uu: number;
  /** emitido em (ms) */
  iat: number;
  /** expira em (ms) — o app renova sozinho antes disso */
  exp: number;
  /**
   * Hash (SHA-256 hex) da chave PÚBLICA do aparelho (EC P-256, gerada no Keystore do aparelho).
   * Opcional por retrocompatibilidade: tokens antigos não têm. Quando presente, o aparelho só
   * é aceito se provar posse da chave privada assinando um desafio (ver verifyDeviceSignature).
   */
  dk?: string;
}

const publicKey = crypto.createPublicKey({ key: Buffer.from(LICENSE_PUBLIC_KEY_B64, 'base64'), format: 'der', type: 'spki' });

/** Tolerância depois de `exp` (aparelho sem internet para renovar). */
export const LICENSE_GRACE_MS = 15 * 24 * 3600_000;

export function signLicense(payload: LicensePayload, privateKey: crypto.KeyObject): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign('sha256', Buffer.from(body), privateKey).toString('base64url');
  return `${body}.${sig}`;
}

/** Confere assinatura e formato. Não olha validade: use `licenseProblem` para isso. */
export function verifyLicense(token: string | undefined | null): LicensePayload | null {
  if (!token || token.length > 2048) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    if (!crypto.verify('sha256', Buffer.from(body), publicKey, Buffer.from(sig, 'base64url'))) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as LicensePayload;
    if (p.v !== 1 || typeof p.fp !== 'string' || typeof p.exp !== 'number' || typeof p.k !== 'string') return null;
    return p;
  } catch {
    return null;
  }
}

// ───── Chave de hardware do aparelho (prova de posse por desafio) ─────

/** Lê uma chave pública EC P-256 em SPKI base64; null se não for isso. */
function parseDeviceKey(spkiB64: string | undefined | null): crypto.KeyObject | null {
  if (!spkiB64 || spkiB64.length > 500) return null;
  try {
    const k = crypto.createPublicKey({ key: Buffer.from(spkiB64, 'base64'), format: 'der', type: 'spki' });
    if (k.asymmetricKeyType !== 'ec') return null;
    if (k.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return null;
    return k;
  } catch {
    return null;
  }
}

/** Chave de aparelho válida? (usado na ativação, antes de amarrar à licença) */
export const isValidDeviceKey = (spkiB64: string | undefined | null) => parseDeviceKey(spkiB64) !== null;

/** Hash que vai dentro do token (`dk`), amarrando a licença a esta chave de aparelho. */
export function deviceKeyHash(spkiB64: string): string {
  return crypto.createHash('sha256').update(spkiB64).digest('hex');
}

/** Nonce aleatório para o desafio (enviado ao aparelho na conexão). */
export const newChallenge = () => crypto.randomBytes(32).toString('base64url');

/**
 * Confere que o aparelho possui a chave privada: assinou `nonce` (ECDSA SHA-256, DER) com a
 * privada correspondente à pública SPKI `spkiB64`. Assinatura em base64url.
 */
export function verifyDeviceSignature(spkiB64: string, nonce: string, sigB64url: string): boolean {
  const key = parseDeviceKey(spkiB64);
  if (!key || !nonce || !sigB64url || sigB64url.length > 400) return false;
  try {
    return crypto.verify('sha256', Buffer.from(nonce), key, Buffer.from(sigB64url, 'base64url'));
  } catch {
    return false;
  }
}

/** Motivo para recusar o token neste aparelho, ou null se está tudo certo. */
export function licenseProblem(p: LicensePayload | null, fingerprint: string | undefined, now = Date.now()): string | null {
  if (!p) return 'Licença inválida';
  if (!fingerprint || p.fp !== fingerprint) return 'Licença vinculada a outro aparelho';
  if (now > p.exp + LICENSE_GRACE_MS) return 'Licença precisa ser renovada (conecte o aparelho à internet)';
  return null;
}

/** Dados de licença que o app Android envia em `info.license` (pareamento e hello). */
export interface DeviceLicenseInfo { token?: string; fp?: string }

/**
 * Servidor próprio: aparelho Android sem licença válida não pode parear nem receber acesso remoto.
 * Nuvem NodeGate (LICENSE_MODE=cloud) e aparelhos Windows não precisam de licença.
 */
export function deviceLicenseIssue(mode: 'cloud' | 'selfhosted', platform: string, info: unknown): string | null {
  if (mode === 'cloud') return null;
  if (platform !== 'ANDROID' && platform !== 'ANDROID_TV') return null;
  const lic = ((info ?? {}) as { license?: DeviceLicenseInfo }).license;
  if (!lic?.token) return 'Este aparelho Android precisa de uma licença NodeGate (compre em nodegate.com.br/licencas)';
  return licenseProblem(verifyLicense(lic.token), lic.fp);
}
