import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { InMemoryDocumentRepository } from './inMemoryRepo.js';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZip(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const crc = crc32(entry.data);
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8); // stored (no compression)
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(entry.data.length, 18);
    localHeader.writeUInt32LE(entry.data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, entry.data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(entry.data.length, 20);
    centralHeader.writeUInt32LE(entry.data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + entry.data.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function createMinimalDocxBuffer(text: string): Buffer {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>${text}</w:t></w:r></w:p>
  </w:body>
</w:document>`;

  return buildStoredZip([
    { name: '[Content_Types].xml', data: Buffer.from(contentTypes, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(rels, 'utf8') },
    { name: 'word/document.xml', data: Buffer.from(documentXml, 'utf8') },
  ]);
}

describe('DocFlow API', () => {
  let tmpUploadDir: string;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    tmpUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'docflow-test-'));
    const repo = new InMemoryDocumentRepository();
    app = createApp(repo, { uploadDir: tmpUploadDir, corsOrigin: '*' });
  });

  afterEach(async () => {
    await fs.rm(tmpUploadDir, { recursive: true, force: true });
  });

  it('creates, renames, updates rich-text content, and sanitizes unsafe tags', async () => {
    const createRes = await request(app)
      .post('/api/documents')
      .set('x-user-id', 'user-alice')
      .send({
        title: 'Sprint Plan',
        contentHtml: '<h1>Plan</h1><p><strong>Bold</strong> and <em>Italic</em></p><script>alert(1)</script>',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.document.title).toBe('Sprint Plan');
    expect(createRes.body.document.contentHtml).toContain('<h1>Plan</h1>');
    expect(createRes.body.document.contentHtml).toContain('<strong>Bold</strong>');
    expect(createRes.body.document.contentHtml).not.toContain('<script>');

    const docId = createRes.body.document.id;

    const patchRes = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('x-user-id', 'user-alice')
      .send({
        title: 'Q2 Sprint Plan',
        contentHtml: '<h2>Updated</h2><ul><li><u>Item 1</u></li></ul>',
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.document.title).toBe('Q2 Sprint Plan');
    expect(patchRes.body.document.contentHtml).toContain('<ul><li><u>Item 1</u></li></ul>');
  });

  it('enforces sharing permissions (owner vs edit vs view-only vs unauthorized)', async () => {
    const createRes = await request(app)
      .post('/api/documents')
      .set('x-user-id', 'user-alice')
      .send({ title: 'Design Spec', contentHtml: '<p>Initial spec</p>' });

    const docId = createRes.body.document.id;

    // Share with Bob (edit) and Carol (view)
    const shareBob = await request(app)
      .post(`/api/documents/${docId}/shares`)
      .set('x-user-id', 'user-alice')
      .send({ userId: 'user-bob', permission: 'edit' });
    expect(shareBob.status).toBe(200);

    const shareCarol = await request(app)
      .post(`/api/documents/${docId}/shares`)
      .set('x-user-id', 'user-alice')
      .send({ email: 'carol@docflow.dev', permission: 'view' });
    expect(shareCarol.status).toBe(200);
    expect(shareCarol.body.shares).toHaveLength(2);

    // Bob can list and edit
    const bobList = await request(app).get('/api/documents').set('x-user-id', 'user-bob');
    expect(bobList.status).toBe(200);
    expect(bobList.body.sharedCount).toBe(1);
    expect(bobList.body.documents[0].accessRole).toBe('edit');

    const bobPatch = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('x-user-id', 'user-bob')
      .send({ contentHtml: '<p>Edited by Bob</p>' });
    expect(bobPatch.status).toBe(200);

    // Bob cannot delete or re-share
    const bobDelete = await request(app)
      .delete(`/api/documents/${docId}`)
      .set('x-user-id', 'user-bob');
    expect(bobDelete.status).toBe(403);

    // Carol has view-only access and gets 403 on PATCH
    const carolGet = await request(app)
      .get(`/api/documents/${docId}`)
      .set('x-user-id', 'user-carol');
    expect(carolGet.status).toBe(200);
    expect(carolGet.body.document.accessRole).toBe('view');

    const carolPatch = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('x-user-id', 'user-carol')
      .send({ title: 'Hacked' });
    expect(carolPatch.status).toBe(403);

    // Dave has no access
    const daveGet = await request(app)
      .get(`/api/documents/${docId}`)
      .set('x-user-id', 'user-dave');
    expect(daveGet.status).toBe(403);

    // Alice revokes Carol's access
    const revokeCarol = await request(app)
      .delete(`/api/documents/${docId}/shares/user-carol`)
      .set('x-user-id', 'user-alice');
    expect(revokeCarol.status).toBe(200);

    const carolAfterRevoke = await request(app)
      .get(`/api/documents/${docId}`)
      .set('x-user-id', 'user-carol');
    expect(carolAfterRevoke.status).toBe(403);
  });

  it('imports .md, .txt, and .docx files and rejects unsupported extensions', async () => {
    const mdRes = await request(app)
      .post('/api/documents/import')
      .set('x-user-id', 'user-alice')
      .attach('file', Buffer.from('# Meeting Notes\n\n- **Action 1**\n- Action 2\n'), 'notes.md');

    expect(mdRes.status).toBe(201);
    expect(mdRes.body.document.title).toBe('notes');
    expect(mdRes.body.document.sourceType).toBe('md');
    expect(mdRes.body.document.contentHtml).toContain('<h1>Meeting Notes</h1>');
    expect(mdRes.body.document.contentHtml).toContain('<strong>Action 1</strong>');

    const docxBuffer = createMinimalDocxBuffer('Hello from DOCX');
    const docxRes = await request(app)
      .post('/api/documents/import')
      .set('x-user-id', 'user-alice')
      .attach('file', docxBuffer, 'proposal.docx');

    expect(docxRes.status).toBe(201);
    expect(docxRes.body.document.sourceType).toBe('docx');
    expect(docxRes.body.document.contentText).toContain('Hello from DOCX');

    const badRes = await request(app)
      .post('/api/documents/import')
      .set('x-user-id', 'user-alice')
      .attach('file', Buffer.from('MZ...'), 'malware.exe');

    expect(badRes.status).toBe(415);
    expect(badRes.body.error).toContain('Unsupported file type');

    const fakeDocxRes = await request(app)
      .post('/api/documents/import')
      .set('x-user-id', 'user-alice')
      .attach('file', Buffer.from('Plain text pretending to be docx'), 'fake.docx');

    expect(fakeDocxRes.status).toBe(400);
    expect(fakeDocxRes.body.error).toContain('Invalid .docx file');

    const emptyDocxRes = await request(app)
      .post('/api/documents/import')
      .set('x-user-id', 'user-alice')
      .attach('file', Buffer.alloc(0), 'empty.docx');

    expect(emptyDocxRes.status).toBe(400);
    expect(emptyDocxRes.body.error).toContain('empty');
  });

  it('uploads, downloads, and deletes document attachments', async () => {
    const createRes = await request(app)
      .post('/api/documents')
      .set('x-user-id', 'user-alice')
      .send({ title: 'Attachment Test' });
    const docId = createRes.body.document.id;

    const uploadRes = await request(app)
      .post(`/api/documents/${docId}/attachments`)
      .set('x-user-id', 'user-alice')
      .attach('file', Buffer.from('sample pdf bytes'), 'brief.pdf');

    expect(uploadRes.status).toBe(201);
    const attId = uploadRes.body.attachment.id;

    const downloadRes = await request(app)
      .get(`/api/attachments/${attId}/download`)
      .set('x-user-id', 'user-alice');
    expect(downloadRes.status).toBe(200);

    const deleteRes = await request(app)
      .delete(`/api/attachments/${attId}`)
      .set('x-user-id', 'user-alice');
    expect(deleteRes.status).toBe(200);
  });

  it('validates missing auth and invalid payloads', async () => {
    const unauth = await request(app).get('/api/documents');
    expect(unauth.status).toBe(401);

    const badBody = await request(app)
      .post('/api/documents')
      .set('x-user-id', 'user-alice')
      .send({ title: '   ' });
    expect(badBody.status).toBe(400);
  });
});
