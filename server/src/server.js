import { loadConfig } from './config/env.js';
import { createPool, initializeSchema } from './config/database.js';
import { createApp } from './app.js';

async function startServer() {
  const config = loadConfig(process.env);
  const pool = createPool(config.db);

  if (config.db.autoInitSchema) {
    await initializeSchema(pool, config.db.database);
  }

  const app = createApp({ config, pool });
  const server = app.listen(config.port, () => {
    console.log(`Easyclip listening on port ${config.port} (${config.nodeEnv})`);
  });

  async function shutdown(signal) {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      try {
        await pool.end();
      } finally {
        process.exit(0);
      }
    });
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
