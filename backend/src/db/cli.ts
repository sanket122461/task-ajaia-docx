import { loadConfig } from '../config.js';
import { initializeDatabase } from './init.js';
import { createPool } from './pool.js';

async function main() {
  const config = loadConfig();
  const pool = createPool(config);
  try {
    await initializeDatabase(config, pool);
    console.log(`Database "${config.db.database}" initialized and seeded successfully.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Database initialization failed:', err);
  process.exit(1);
});
