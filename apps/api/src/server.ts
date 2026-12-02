import { buildApp } from './app.js';
import { config } from './config.js';

const app = await buildApp();
await app.listen({ port: config.port, host: '0.0.0.0' });
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { app.close().then(() => process.exit(0)); });
