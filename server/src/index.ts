import 'dotenv/config';
import { isMockMode, validateEnv } from './config/env.js';
import { createApp } from './app.js';
import { closeDb } from './db/index.js';

const config = (() => {
  try {
    return validateEnv();
  } catch (error) {
    console.error('\nFailed to start the server:');
    console.error(
      error instanceof Error ? error.message : String(error)
    );
    process.exit(1);
  }
})();

if (isMockMode()) {
  console.warn(
    'MOCK_EXTERNALS=true: dev login, mock AI, and mock checkout are enabled. Never use this in production.'
  );
}

const app = createApp();

const server = app.listen(config.PORT, () => {
  console.log(`Server running on http://localhost:${config.PORT}`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down.`);

  server.close(() => {
    closeDb()
      .catch((error) => {
        console.error('Failed to close the database pool:', error);
      })
      .finally(() => process.exit(0));
  });

  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
