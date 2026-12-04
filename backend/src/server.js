import app from './app.js';
import {validateEnv} from './config/env.js';

async function startServer() {
  const envCheck = validateEnv();
  if (envCheck.warnings.length > 0) {
    for (const warning of envCheck.warnings) {
      console.warn(`[Env] ${warning}`);
    }
  } else {
    console.log('[Env] Environment configuration validated.');
  }

  const server = app.listen(envCheck.port, '0.0.0.0', () => {
    console.log(
      `[Server] SidBoard backend listening on http://localhost:${envCheck.port} (${envCheck.nodeEnv})`
    );
  });

  const shutdown = (signal) => {
    console.log(`[Server] ${signal} received. Closing server...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error('[Server] Fatal startup error:', error?.message || error);
  process.exit(1);
});
