import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { initializeDatabase } from './db/init.js';
import { createPool } from './db/pool.js';
import { MySqlDocumentRepository } from './services/documentRepository.js';

async function bootstrap() {
  const config = loadConfig();
  const pool = createPool(config);

  await initializeDatabase(config, pool);

  const repo = new MySqlDocumentRepository(pool);
  const app = createApp(repo, {
    corsOrigin: config.corsOrigin,
    uploadDir: config.uploadDir,
  });

  const server = app.listen(config.port, () => {
    console.log(`DocFlow API listening on http://localhost:${config.port}`);
    console.log(
      `Connected to MySQL at ${config.db.host}:${config.db.port}/${config.db.database}`
    );
  });

  const shutdown = async () => {
    server.close();
    await pool.end();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start DocFlow backend:', err);
  process.exit(1);
});
