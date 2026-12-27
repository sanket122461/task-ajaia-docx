# Architecture Note — DocFlow

## What Was Prioritized & Why

1. **Relational MySQL Persistence with Repository Abstraction**
   - Modeled `users`, `documents`, `document_shares` (`ENUM('view', 'edit')` with `UNIQUE(document_id, shared_with_user_id)`), and `document_attachments` in MySQL (`backend/src/db/schema.sql`) with foreign-key cascades.
   - Isolated SQL queries behind `DocumentRepository` (`MySqlDocumentRepository`), enabling fast deterministic `supertest` integration tests via `InMemoryDocumentRepository` while exercising the exact same Express routes and `zod` validation.

2. **Sanitized Rich-Text HTML (`content_html`) Over Complex CRDTs**
   - Instead of building operational transformation / CRDTs (out of scope for this milestone), we prioritized reliable formatting persistence (`h1`–`h3`, `strong`, `em`, `u`, `ul`, `ol`, `li`, `blockquote`, `code`) using `sanitize-html` on the server and a dual `content_text` column for search/snippets.
   - Both the React `contentEditable` editor and the React Native `WebView` editor read and write the exact same HTML format.

3. **Product-Relevant File Pipelines & Clear Access Control**
   - **Document Import**: `.txt`, `.md` (`marked`), and `.docx` (`mammoth`) convert into editable rich-text documents (new doc or append to draft), with strict extension, ZIP-header, and 5 MB size validation.
   - **Attachments**: Supports `.txt`, `.md`, `.docx`, `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp` (max 5 MB) with owner/editor upload and shared-user download.
   - **Sharing**: Seeded demo accounts (`Alice Chen`, `Bob Patel`, `Carol Kim`, `Dave Rivera`) + email sign-in allow instant verification of `Owner`, `Can Edit`, and `View Only` permissions across refreshes.

## Intentional Scope Cuts & Next 2–4 Hours
- **Deprioritized**: Real-time multi-cursor WebSocket sync, commenting/suggestion mode, and full OAuth/JWT password auth.
- **Next 2–4 Hours**: Add document version history snapshots (`document_versions` table), WebSocket presence/live-save notifications, and export to `.md` / `.pdf`.
