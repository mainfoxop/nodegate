/**
 * Teste ponta a ponta contra um ambiente rodando (padrão: http://localhost:4000).
 * Cria conta → gera código → agente simulado vincula → gateway → sessão remota →
 * relay (aparelho manda quadros, visualizador recebe e manda comando) → encerra.
 *
 * Uso: node apps/api/test/e2e.mjs [https://seu-servidor]
 */
import WebSocket from 'ws';

const BASE = process.argv[2] || process.env.E2E_BASE || 'http://localhost:4000';
let cookie = '';
const ok = (m) => console.log('  ✓ ' + m);
const fail = (m) => { console.error('  ✗ ' + m); process.exit(1); };

async function api(path, body, method) {
  const r = await fetch(BASE + path, {
    method: method || (body ? 'POST' : 'GET'),
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const sc = r.headers.get('set-cookie');
  if (sc) cookie = sc.split(';')[0];
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${path} → ${r.status} ${JSON.stringify(data)}`);
  return data;
}

const email = `e2e+${Date.now()}@example.com`;
console.log('NodeGate E2E em', BASE);

await api('/api/auth/register', { name: 'Teste E2E', company: 'Empresa E2E', email, password: 'senha-forte-123' });
const me = await api('/api/me');
me.role === 'OWNER' ? ok(`conta criada (${me.org.name}, plano ${me.org.plan})`) : fail('papel errado');

const pc = await api('/api/pairing-codes', {});
ok(`código de vinculação ${pc.display}`);

const pair = await fetch(BASE + '/agent/v1/pair', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ code: pc.display, info: { platform: 'ANDROID_TV', manufacturer: 'Simulador', model: 'E2E Box', osVersion: 'Android 12', agentVersion: '0.0.1-e2e' } }),
}).then((r) => r.json());
pair.token ? ok(`agente vinculado: ${pair.name} (${pair.deviceId})`) : fail('pair: ' + JSON.stringify(pair));

// ── Agente simulado ──
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 7), Buffer.from([0xff, 0xd9])]);
let relayWs = null;
let gotCmd = null;
const gw = new WebSocket(pair.wsUrl, { headers: { authorization: `Bearer ${pair.token}` } });
await new Promise((res, rej) => {
  gw.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.t === 'welcome') {
      gw.send(JSON.stringify({ t: 'hello', protocol: 1, info: { platform: 'ANDROID_TV', model: 'E2E Box', agentVersion: '0.0.1-e2e', screen: { w: 1920, h: 1080 }, a11y: true } }));
      gw.send(JSON.stringify({ t: 'telemetry', data: { ramTotalMb: 2048, ramFreeMb: 900, storageTotalMb: 8000, storageFreeMb: 3100, ipLocal: '192.168.0.50', network: 'wifi', uptimeSec: 3600 } }));
      res();
    }
    if (m.t === 'cmd' && m.name === 'remote_start') {
      const p = m.params;
      const q = new URLSearchParams({ sid: p.sid, dev: p.dev, exp: String(p.exp), sig: p.sig });
      relayWs = new WebSocket(`${p.relayUrl}?${q}`);
      relayWs.on('open', () => {
        gw.send(JSON.stringify({ t: 'resp', id: m.id, ok: true }));
        relayWs.send(JSON.stringify({ t: 'state', state: 'capture_ready', w: 1920, h: 1080, a11y: true, codec: 'jpeg' }));
        const t = setInterval(() => relayWs.readyState === 1 ? relayWs.send(JPEG) : clearInterval(t), 100);
      });
      relayWs.on('message', (d, bin) => { if (!bin) { const o = JSON.parse(d.toString()); if (o.t === 'cmd') gotCmd = o; } });
    }
    if (m.t === 'cmd' && m.name === 'get_info') gw.send(JSON.stringify({ t: 'resp', id: m.id, ok: true, data: { hello: 'mundo' } }));
    if (m.t === 'cmd' && m.name === 'remote_stop') { relayWs?.close(); gw.send(JSON.stringify({ t: 'resp', id: m.id, ok: true })); }
  });
  gw.on('error', rej);
  setTimeout(() => rej(new Error('gateway sem welcome')), 8000);
});
ok('gateway conectado (welcome + hello + telemetria)');

await new Promise((r) => setTimeout(r, 500));
const { device } = await api(`/api/devices/${pair.deviceId}`);
device.online ? ok(`painel vê o aparelho online · RAM ${device.telemetry?.ramTotalMb} MB`) : fail('aparelho não aparece online');

const r = await api(`/api/devices/${pair.deviceId}/command`, { name: 'get_info' });
r.data?.hello === 'mundo' ? ok('comando com resposta (get_info)') : fail('comando sem resposta');

// ── Sessão remota ──
const s = await api(`/api/devices/${pair.deviceId}/remote`, {});
s.delivered ? ok(`sessão ${s.sid.slice(0, 8)}… entregue ao aparelho`) : fail('remote_start não entregue');

const viewer = new WebSocket(s.viewerUrl);
let frames = 0, bytes = 0, state = null;
const t0 = Date.now();
let firstFrameMs = null;
viewer.on('message', (d, bin) => {
  if (bin) { frames++; bytes += d.length; if (firstFrameMs === null) firstFrameMs = Date.now() - t0; }
  else { const o = JSON.parse(d.toString()); if (o.t === 'state') state = o; }
});
await new Promise((res) => viewer.on('open', res));
viewer.send(JSON.stringify({ t: 'cmd', a: 'tap', x: 0.5, y: 0.25 }));
await new Promise((res) => setTimeout(res, 2500));
frames > 5 ? ok(`visualizador recebeu ${frames} quadros (${(bytes / 1024).toFixed(0)} KB), 1º quadro em ${firstFrameMs} ms`) : fail(`poucos quadros: ${frames}`);
state?.state === 'capture_ready' ? ok('estado do aparelho chegou ao visualizador') : fail('sem estado');
gotCmd?.a === 'tap' && gotCmd.x === 0.5 ? ok('toque do visualizador chegou ao aparelho') : fail('comando não chegou ao aparelho');

// Ticket forjado deve ser recusado
const bad = new WebSocket(s.viewerUrl.replace(/sig=[0-9a-f]+/, 'sig=' + '0'.repeat(64)));
await new Promise((res) => { bad.on('error', res); bad.on('unexpected-response', res); bad.on('open', () => fail('relay aceitou ticket forjado')); });
ok('relay recusou ticket forjado');

await api(`/api/remote/${s.sid}/stop`, {});
await new Promise((res) => setTimeout(res, 800));
const sess = await api(`/api/sessions?deviceId=${pair.deviceId}`);
sess.sessions[0]?.endedAt ? ok('sessão encerrada e registrada no histórico') : fail('sessão não encerrada');
const audit = await api('/api/audit');
const acts = audit.logs.map((l) => l.action);
['remote.started', 'remote.ended', 'device.paired', 'device.cmd.get_info'].every((a) => acts.includes(a)) ? ok(`auditoria registrou ${acts.length} eventos`) : fail('auditoria incompleta: ' + acts);

// Limpeza
await api(`/api/devices/${pair.deviceId}`, null, 'DELETE');
ok('aparelho removido (agente recebe "unpaired")');
viewer.close(); gw.close();
console.log('\nTudo certo ✔');
process.exit(0);
