import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import websocket from '@fastify/websocket';
import rateLimit from '@fastify/rate-limit';
import { ZodError } from 'zod';
import { config } from './config.js';
import { db } from './lib/db.js';
import { registerAuth } from './lib/auth.js';
import { HttpError } from './lib/http.js';
import { registerGateway, onlineCount } from './gateway.js';
import { authRoutes } from './routes/auth.js';
import { deviceRoutes } from './routes/devices.js';
import { remoteRoutes } from './routes/remote.js';
import { agentRoutes } from './routes/agent.js';
import { orgRoutes } from './routes/org.js';
import { billingRoutes } from './routes/billing.js';
import { adminRoutes } from './routes/admin.js';
import { setupBilling } from './lib/billing.js';

export async function buildApp() {
  const app = Fastify({
    logger: { level: process.env.LOG_LEVEL || 'info' },
    trustProxy: true,
    bodyLimit: 1024 * 1024,
  });

  await app.register(cookie);
  await app.register(rateLimit, { global: true, max: 600, timeWindow: '1 minute', keyGenerator: (r) => String(r.headers['x-real-ip'] || r.ip) });
  await app.register(websocket, { options: { maxPayload: 1024 * 1024 } });

  registerAuth(app);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message, code: err.code });
    if (err instanceof ZodError) return reply.code(400).send({ error: 'Dados inválidos', code: 'validation', issues: err.issues });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ error: (err as Error).message, code: (err as { code?: string }).code });
    req.log.error(err);
    return reply.code(500).send({ error: 'Erro interno', code: 'internal' });
  });

  app.get('/health', async () => ({ ok: true, agents: onlineCount() }));

  registerGateway(app);
  await app.register(authRoutes);
  await app.register(deviceRoutes);
  await app.register(remoteRoutes);
  await app.register(agentRoutes);
  await app.register(orgRoutes);
  await app.register(billingRoutes);
  await app.register(adminRoutes);

  // Módulos opcionais que não fazem parte do código aberto (ex.: loja de licenças da nuvem).
  // O caminho fica numa variável para o TypeScript não exigir a pasta no build.
  const privateModules = ['./licensing-server/index.js'];
  for (const mod of privateModules) {
    try {
      const m = (await import(mod)) as { default: import('fastify').FastifyPluginAsync };
      await app.register(m.default);
    } catch (e) {
      const err = e as { code?: string; message?: string };
      // Só ignora quando o próprio módulo não existe (não mascara erro de import dentro dele).
      if (err.code !== 'ERR_MODULE_NOT_FOUND' || !String(err.message).includes(mod.split('/')[1])) throw e;
    }
  }

  // Produtos, preços, webhook e portal do Stripe (em segundo plano, não atrasa a subida).
  app.addHook('onReady', async () => {
    void setupBilling(app.log);
    // Super admins declarados no ambiente (PLATFORM_ADMIN_EMAILS) — só promove, nunca rebaixa.
    if (config.platformAdminEmails.length) {
      const r = await db.user.updateMany({ where: { email: { in: config.platformAdminEmails }, isPlatformAdmin: false }, data: { isPlatformAdmin: true } });
      if (r.count) app.log.info({ n: r.count }, 'super admins promovidos pelo ambiente');
    }
  });

  app.addHook('onClose', async () => { await db.$disconnect(); });
  return app;
}

