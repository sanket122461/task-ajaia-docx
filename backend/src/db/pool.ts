import mysql from 'mysql2/promise';
import type { AppConfig } from '../config.js';

export function createPool(config: AppConfig): mysql.Pool {
  return mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    waitForConnections: true,
    connectionLimit: 10,
    namedPlaceholders: false,
    multipleStatements: true,
  });
}
