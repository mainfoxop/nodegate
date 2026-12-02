/**
 * NodeGate Relay — mídia e controle de uma sessão remota.
 * Testado em produção na Nuvem NodeGate.
 *
 * O aparelho (role=device) e os visualizadores (role=viewer) entram na MESMA sala (sid).
 *  - aparelho → visualizadores: vídeo (binário) + estado (JSON)
 *  - visualizadores → aparelho: comandos (JSON)
 * Acesso por ticket assinado pela API: sig = hmac(secret, `${role}|${sid}|${dev}|${exp}`)
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer, type WebSocket } from 'ws';
import { FILE_CHUNK_MAX, FRAME_FILE_CHUNK, FRAME_H264_DELTA, FRAME_H264_KEY, ticketPayload, type RelayRole } from '@nodegate/protocol';

const PORT = parseInt(process.env.PORT || '8795', 10);
const SECRET = process.env.RELAY_SECRET || '';
const API = (process.env.API_INTERNAL_URL || '').replace(/\/+$/, '');
const MAX_VIEWERS = parseInt(process.env.MAX_VIEWERS || '4', 10);
const VIEWER_BUFFER_LIMIT = 512 * 1024; // acima disso o quadro é descartado (atraso > ~1 s) e o visualizador espera a próxima chave
if (!SECRET) { console.error('RELAY_SECRET ausente'); process.exit(1); }

interface Peer extends WebSocket { role: RelayRole; sid: string; alive: boolean; ip: string; needKey: boolean }
interface Room {
  dev: string;
  device: Peer | null;
  viewers: Set<Peer>;
  started: number;
  bytes: number;
  frames: number;
  lastFrame?: Buffer | null;
  lastState?: string;
  lastKeyReq?: number;
}

const rooms = new Map<string, Room>();
let totalBytes = 0;

function log(obj: Record<string, unknown>) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), ...obj }));
}

function notifyApi(body: Record<string, unknown>) {
  if (!API) return;
  fetch(`${API}/internal/relay-event`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-relay-secret': SECRET }, body: JSON.stringify(body),
  }).catch(() => {});
}

export function verify(role: RelayRole, q: URLSearchParams, secret = SECRET, now = Date.now()) {
  const sid = q.get('sid') || '', dev = q.get('dev') || '', exp = q.get('exp') || '', sig = q.get('sig') || '';
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(sid) || !/^[A-Za-z0-9_-]{4,64}$/.test(dev) || !/^\d+$/.test(exp) || !/^[0-9a-f]{64}$/.test(sig)) return null;
  if (parseInt(exp, 10) < now / 1000) return null;
  const good = crypto.createHmac('sha256', secret).update(ticketPayload(role, sid, dev, parseInt(exp, 10))).digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
  return { sid, dev };
}

function room(sid: string, dev: string): Room | null {
  let r = rooms.get(sid);
  if (!r) { r = { dev, device: null, viewers: new Set(), started: Date.now(), bytes: 0, frames: 0 }; rooms.set(sid, r); }
  return r.dev === dev ? r : null; // ticket de outro aparelho para a mesma sala: recusa
}

function sendJson(ws: WebSocket | null, obj: unknown) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function toViewers(r: Room, obj: unknown) { for (const v of r.viewers) sendJson(v, obj); }

/** Pede um quadro-chave ao aparelho (no máximo a cada 800 ms). */
function askKey(r: Room) {
  const now = Date.now();
  if (now - (r.lastKeyReq || 0) < 800) return;
  r.lastKeyReq = now;
  sendJson(r.device, { t: 'keyframe' });
}

function cleanup(sid: string) {
  const r = rooms.get(sid);
  if (r && !r.device && r.viewers.size === 0) {
    rooms.delete(sid);
    const secs = Math.round((Date.now() - r.started) / 1000), mb = +(r.bytes / 1048576).toFixed(1);
    log({ ev: 'room_closed', sid, dev: r.dev, secs, mb, frames: r.frames });
    notifyApi({ ev: 'session_end', sid, secs, mb });
  }
}

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    let viewers = 0;
    for (const r of rooms.values()) viewers += r.viewers.size;
    return res.end(JSON.stringify({ ok: true, rooms: rooms.size, viewers, mbTotal: +(totalBytes / 1048576).toFixed(1) }));
  }
  // Salas vivas (para a API contar acessos simultâneos por plano). Só com o segredo do relay.
  if (req.url === '/internal/rooms') {
    const h = Buffer.from(String(req.headers['x-relay-secret'] || ''));
    const s = Buffer.from(SECRET);
    if (h.length !== s.length || !crypto.timingSafeEqual(h, s)) { res.writeHead(401); return res.end(); }
    res.writeHead(200, { 'content-type': 'application/json' });
    const list = [...rooms.entries()].map(([sid, r]) => ({ sid, viewers: r.viewers.size, device: !!r.device }));
    return res.end(JSON.stringify({ rooms: list }));
  }
  res.writeHead(404); res.end();
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024, perMessageDeflate: false });

server.on('upgrade', (req, socket, head) => {
  const u = new URL(req.url || '/', 'http://x');
  const role = u.pathname.replace(/\/+$/, '').split('/').pop();
  if (role !== 'device' && role !== 'viewer') { socket.destroy(); return; }
  const ok = verify(role, u.searchParams);
  if (!ok) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => {
    const p = ws as Peer;
    p.role = role; p.sid = ok.sid; p.alive = true; p.needKey = true;
    p.ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket.remoteAddress || '');
    onConnection(p, ok.dev);
  });
});

function onConnection(ws: Peer, dev: string) {
  const sid = ws.sid;
  const r = room(sid, dev);
  if (!r) { ws.close(4002, 'sala de outro aparelho'); return; }
  ws.on('pong', () => { ws.alive = true; });

  if (ws.role === 'device') {
    if (r.device) { try { r.device.close(4000, 'substituido'); } catch { /* */ } }
    r.device = ws;
    log({ ev: 'device_join', sid, dev, ip: ws.ip });
    toViewers(r, { t: 'device_online' });
    sendJson(ws, { t: 'viewers', n: r.viewers.size });

    ws.on('message', (data: Buffer, isBinary) => {
      if (isBinary) {
        r.bytes += data.length; r.frames++; totalBytes += data.length;
        const tipo = data[0];
        if (tipo === FRAME_H264_KEY || tipo === FRAME_H264_DELTA) {
          if (tipo === FRAME_H264_KEY) r.lastFrame = data; // quem entrar recebe a última imagem completa
          for (const v of r.viewers) {
            if (v.readyState !== 1) continue;
            if (v.bufferedAmount >= VIEWER_BUFFER_LIMIT) { v.needKey = true; askKey(r); continue; }
            if (tipo === FRAME_H264_KEY) { v.needKey = false; v.send(data, { binary: true }); }
            else if (!v.needKey) v.send(data, { binary: true });
            else askKey(r);
          }
          return;
        }
        // JPEG: guardado para quem entrar com a tela parada (o aparelho só envia quando muda)
        r.lastFrame = data;
        for (const v of r.viewers) if (v.readyState === 1 && v.bufferedAmount < VIEWER_BUFFER_LIMIT) v.send(data, { binary: true });
      } else {
        const s = data.toString();
        if (s.length > 64 * 1024) return;
        if (s.includes('"t":"state"')) r.lastState = s;
        for (const v of r.viewers) if (v.readyState === 1) v.send(s);
      }
    });
    ws.on('close', () => {
      if (r.device === ws) { r.device = null; r.lastFrame = null; toViewers(r, { t: 'device_offline' }); }
      log({ ev: 'device_left', sid, dev });
      cleanup(sid);
    });
  } else {
    if (r.viewers.size >= MAX_VIEWERS) { ws.close(4001, 'limite de visualizadores'); return; }
    r.viewers.add(ws);
    log({ ev: 'viewer_join', sid, dev, ip: ws.ip, n: r.viewers.size });
    sendJson(ws, { t: r.device ? 'device_online' : 'device_waiting' });
    // Quem entra já recebe o último estado (resolução, acessibilidade) e o último quadro.
    if (r.device && r.lastState) ws.send(r.lastState);
    if (r.device && r.lastFrame) { ws.send(r.lastFrame, { binary: true }); if (r.lastFrame[0] === FRAME_H264_KEY) ws.needKey = false; }
    if (r.device) askKey(r);
    sendJson(r.device, { t: 'viewers', n: r.viewers.size, join: true });
    toViewers(r, { t: 'viewers', n: r.viewers.size });

    ws.on('message', (data: Buffer, isBinary) => {
      if (isBinary) {
        // Único binário aceito do visualizador: pedaço de arquivo enviado ao aparelho.
        if (data[0] !== FRAME_FILE_CHUNK || data.length > FILE_CHUNK_MAX + 5) return;
        if (r.device && r.device.readyState === 1) { r.device.send(data, { binary: true }); r.bytes += data.length; totalBytes += data.length; }
        return;
      }
      const s = data.toString();
      if (s.length > 16 * 1024) return;
      if (r.device && r.device.readyState === 1) r.device.send(s);
    });
    ws.on('close', () => {
      r.viewers.delete(ws);
      sendJson(r.device, { t: 'viewers', n: r.viewers.size });
      toViewers(r, { t: 'viewers', n: r.viewers.size });
      log({ ev: 'viewer_left', sid, dev });
      cleanup(sid);
    });
  }
}

// Sala sem visualizador por 3 min: o aparelho encerra sozinho; aqui só avisamos a API.
setInterval(() => {
  for (const [sid, r] of rooms) {
    if (r.viewers.size === 0 && !r.device && Date.now() - r.started > 60_000) cleanup(sid);
  }
}, 30_000);

setInterval(() => {
  for (const c of wss.clients) {
    const p = c as Peer;
    if (!p.alive) { try { p.terminate(); } catch { /* */ } continue; }
    p.alive = false; try { p.ping(); } catch { /* */ }
  }
}, 20_000);

if (process.env.NODE_ENV !== 'test') {
  server.listen(PORT, '0.0.0.0', () => log({ ev: 'listening', port: PORT }));
}
export { server };
