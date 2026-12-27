# AI-Native Workflow Note

## AI Tools Used
- **Antigravity (Google Deepmind AI coding assistant)**: Used for full-stack scaffolding, TypeScript API & React/Tailwind UI implementation, React Native (Expo) companion app, automated Vitest test generation, and debugging.

## Where AI Materially Sped Up Work
- **Boilerplate & Multi-Target Alignment**: Generated the aligned TypeScript interfaces across `backend/`, `web/`, and `mobile/` so all three clients share one contract (`DocumentSummary`, `DocumentDetail`, `DocumentShareInfo`, `DocumentAttachmentInfo`).
- **Test Harness & Edge-Case Coverage**: Built the `InMemoryDocumentRepository` test double and a pure-Node ZIP builder in `backend/tests/documents.test.ts` to test real `mammoth` `.docx` parsing, `.md`/`.txt` imports, attachment uploads, and `owner`/`edit`/`view` access control without requiring a running database during unit/CI runs.
- **Containerization**: Drafted `backend/Dockerfile`, `web/Dockerfile`, `web/nginx.conf`, and `docker-compose.yml` for reproducible deployment.

## What AI-Generated Output Was Changed or Rejected
1. **MySQL `VARCHAR(36)` ID Length Mismatch**: Initial schema used `VARCHAR(36)` while repository IDs used prefixed UUIDs (`doc-<uuid>`, 40 chars), which failed when tested against real MySQL (`ER_DATA_TOO_LONG`). Updated `schema.sql` to `VARCHAR(64)` and standardized generated IDs to 36-char `crypto.randomUUID()`.
2. **Backend Build Script Missing SQL Asset**: `tsc` did not copy `src/db/schema.sql` into `dist/db/`, which prevented `node dist/index.js` from starting in production mode. Updated `backend/package.json` `build` script to copy `schema.sql` into `dist/db/`.
3. **`.docx` Import Error Handling**: Initial `mammoth.convertToHtml` call threw an unhandled `500` error when given an empty or renamed non-ZIP `.docx` file. Added ZIP magic-byte (`PK`) and empty-buffer validation in `backend/src/utils/html.ts`, mapping invalid files to `400 Bad Request`.
4. **Share Modal Flexbox Overflow**: Long user names/emails in the `<select>` pushed the permission dropdown and Share button outside the modal. Added `min-w-0 flex-1 truncate` and `shrink-0` grouping in `web/src/components/ShareModal.tsx`.

## How Correctness, UX Quality, and Reliability Were Verified
- **Automated Tests**:
  - `backend`: `npm test` (5 Vitest + Supertest integration tests covering CRUD, HTML sanitization, `.md`/`.docx` import, invalid `.docx`/`.exe` rejection, attachments, and `owner`/`edit`/`view` permissions).
  - `web`: `npm test` (Vitest + React Testing Library verifying `Owned by Me` vs `Shared with Me` rendering and rich-text toolbar).
- **Typechecking & Production Builds**: Verified `npm --prefix backend run build`, `npm --prefix web run build`, and `npm --prefix mobile run typecheck` (`tsc --noEmit`).
- **Live MySQL Smoke Testing**: Ran `npm --prefix backend run db:init` and tested `node dist/index.js` directly against XAMPP MySQL (`127.0.0.1:3306/docflow_db`).
