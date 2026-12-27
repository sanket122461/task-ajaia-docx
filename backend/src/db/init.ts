import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import type { AppConfig } from '../config.js';
import { extractPlainText, sanitizeRichHtml } from '../utils/html.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SEED_USERS = [
  {
    id: 'user-alice',
    name: 'Alice Chen',
    email: 'alice@docflow.dev',
    avatarColor: '#2563eb',
  },
  {
    id: 'user-bob',
    name: 'Bob Patel',
    email: 'bob@docflow.dev',
    avatarColor: '#059669',
  },
  {
    id: 'user-carol',
    name: 'Carol Kim',
    email: 'carol@docflow.dev',
    avatarColor: '#9333ea',
  },
  {
    id: 'user-dave',
    name: 'Dave Rivera',
    email: 'dave@docflow.dev',
    avatarColor: '#ea580c',
  },
];

const SEED_DOCUMENTS = [
  {
    id: 'doc-welcome',
    title: 'Welcome to DocFlow',
    ownerId: 'user-alice',
    contentHtml: `<h1>Welcome to DocFlow</h1><p>This is a collaborative rich-text document workspace backed by <strong>MySQL</strong>.</p><h2>What you can do here</h2><ul><li><strong>Format text</strong> with bold, <em>italic</em>, <u>underline</u>, headings, and lists.</li><li><strong>Import files</strong> from <code>.txt</code>, <code>.md</code>, or <code>.docx</code> directly into editable documents.</li><li><strong>Attach reference files</strong> to any document and download them anytime.</li><li><strong>Share with teammates</strong> using View Only or Can Edit permissions.</li></ul><p>Try switching users in the top-right bar to see how shared access works for <strong>Bob Patel</strong>!</p>`,
  },
  {
    id: 'doc-product-spec',
    title: 'Q1 Product Roadmap',
    ownerId: 'user-alice',
    contentHtml: `<h2>Q1 Product Roadmap</h2><p>Key deliverables for this milestone:</p><ol><li>Rich-text editor with reliable persistence</li><li>Document import pipeline (.txt, .md, .docx)</li><li>Cross-platform React Native companion app</li></ol><p><u>Note:</u> Shared with Bob (edit) and Carol (view only).</p>`,
  },
  {
    id: 'doc-bob-notes',
    title: 'Engineering Architecture Notes',
    ownerId: 'user-bob',
    contentHtml: `<h2>Engineering Architecture Notes</h2><p>This document belongs to <strong>Bob Patel</strong> and is shared with Alice as <em>View Only</em> so you can inspect both sides of ownership.</p><ul><li>Backend: Express + TypeScript + MySQL2</li><li>Web: React + TypeScript + Tailwind CSS</li><li>Mobile: React Native + Expo</li></ul>`,
  },
];

const SEED_SHARES = [
  {
    id: 'share-1',
    documentId: 'doc-product-spec',
    sharedWithUserId: 'user-bob',
    permission: 'edit',
    sharedByUserId: 'user-alice',
  },
  {
    id: 'share-2',
    documentId: 'doc-product-spec',
    sharedWithUserId: 'user-carol',
    permission: 'view',
    sharedByUserId: 'user-alice',
  },
  {
    id: 'share-3',
    documentId: 'doc-bob-notes',
    sharedWithUserId: 'user-alice',
    permission: 'view',
    sharedByUserId: 'user-bob',
  },
];

export async function initializeDatabase(config: AppConfig, pool: mysql.Pool): Promise<void> {
  // Ensure target database exists before running schema statements on the pool.
  const bootstrapConn = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
  });

  try {
    const safeDbName = config.db.database.replace(/[^a-zA-Z0-9_]/g, '');
    if (!safeDbName) {
      throw new Error('Invalid DB_NAME configuration.');
    }
    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${safeDbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
  } finally {
    await bootstrapConn.end();
  }

  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = await fs.readFile(schemaPath, 'utf8');
  await pool.query(schemaSql);

  await seedInitialData(pool);
}

export async function seedInitialData(pool: mysql.Pool): Promise<void> {
  for (const user of SEED_USERS) {
    await pool.execute(
      `INSERT IGNORE INTO users (id, name, email, avatar_color) VALUES (?, ?, ?, ?)`,
      [user.id, user.name, user.email, user.avatarColor]
    );
  }

  const [docCountRows] = await pool.query<mysql.RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM documents`
  );
  const existingCount = Number(docCountRows[0]?.total ?? 0);

  if (existingCount === 0) {
    for (const doc of SEED_DOCUMENTS) {
      const cleanHtml = sanitizeRichHtml(doc.contentHtml);
      const plainText = extractPlainText(cleanHtml);
      await pool.execute(
        `INSERT INTO documents (id, title, content_html, content_text, owner_id) VALUES (?, ?, ?, ?, ?)`,
        [doc.id, doc.title, cleanHtml, plainText, doc.ownerId]
      );
    }

    for (const share of SEED_SHARES) {
      await pool.execute(
        `INSERT IGNORE INTO document_shares (id, document_id, shared_with_user_id, permission, shared_by_user_id) VALUES (?, ?, ?, ?, ?)`,
        [share.id, share.documentId, share.sharedWithUserId, share.permission, share.sharedByUserId]
      );
    }
  }
}
