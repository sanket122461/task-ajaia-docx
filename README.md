# DocFlow — Collaborative Rich-Text Document Workspace

A full-stack collaborative document creation, file import, and sharing application built with:

- **Web Frontend**: React 18 + TypeScript + Tailwind CSS + Vite (`web/`)
- **Mobile App**: React Native + Expo + TypeScript (`mobile/`)
- **Backend API**: Node.js + Express + TypeScript (`backend/`)
- **Database**: MySQL (`mysql2/promise`, InnoDB schema + auto-seeding)

---

## Core Capabilities

1. **Document Creation & Rich-Text Editing**
   - Create, rename, save, reopen, and delete documents.
   - Browser & mobile rich-text toolbar: **Bold**, *Italic*, <u>Underline</u>, **Headings** (`H1`, `H2`, `H3`, Normal text), **Bulleted lists**, **Numbered lists**, and Clear Formatting.
   - Debounced auto-save (1.2s), manual **Save** button, and `Ctrl+S` / `Cmd+S` keyboard shortcut.

2. **File Upload (Import & Attachments)**
   - **Import into Editable Document**:
     - Supported file types: **`.txt`**, **`.md`**, **`.docx`** (maximum **5 MB**).
     - Converts plain text, Markdown (`marked`), or Word `.docx` (`mammoth`) into sanitized rich-text HTML.
     - Users can either create a **new editable document** from the file or **append into the currently open draft**.
   - **Document Attachments**:
     - Supported file types: **`.txt`**, **`.md`**, **`.docx`**, **`.pdf`**, **`.png`**, **`.jpg`**, **`.jpeg`**, **`.webp`** (maximum **5 MB**).
     - Associates downloadable files with a document; owners and editors can upload/remove, view-only collaborators can download.
   - Unsupported file extensions or oversized files are rejected with clear `415` / `413` validation messages in both UI and API.

3. **Sharing & Access Control**
   - Every document has an explicit **Owner**.
   - Owners can grant access to other users (by picking from users or entering an email) with **`Can Edit`** (`edit`) or **`View Only`** (`view`) permissions, update permissions, or revoke access.
   - The sidebar visibly separates **Owned by Me** and **Shared with Me** with clear owner/role badges (`Owner`, `Can Edit`, `View Only`).
   - Seeded demo accounts (`Alice Chen`, `Bob Patel`, `Carol Kim`, `Dave Rivera`) plus custom account sign-in/creation let reviewers switch users in two clicks to verify shared access behavior.

4. **MySQL Persistence**
   - `users`, `documents`, `document_shares`, and `document_attachments` tables in MySQL (`backend/src/db/schema.sql`).
   - Sanitized HTML (`content_html`) and extracted plain text (`content_text`) are persisted so formatting and search survive refreshes and restarts.

---

## Project Structure

```text
├── backend/              # Express + TypeScript + MySQL2 REST API & Vitest suite
├── web/                  # React + TypeScript + Tailwind CSS web workspace
├── mobile/               # React Native + Expo TypeScript companion app
├── docker-compose.yml    # One-command MySQL + Backend + Web deployment stack
└── README.md
```

---

## Local Setup & Run Instructions

### Prerequisites
- **Node.js 20+** and **npm**
- **MySQL 8.0+** (or **XAMPP MySQL** on Windows)

### 1. Start MySQL & Configure Backend
If using XAMPP on Windows, start **MySQL** from the XAMPP Control Panel (default `127.0.0.1:3306`, user `root`, empty password).

```bash
cd backend
cp .env.example .env
npm install
npm run db:init   # Creates docflow_db, tables, and seeds 4 demo users + sample docs
npm run dev       # Starts API on http://localhost:4000
```

> Note: `npm run dev` also runs `initializeDatabase()` automatically on startup, so `docflow_db` is created and seeded even if you skip `npm run db:init`.

### 2. Run the React + Tailwind Web App
```bash
cd web
npm install
npm run dev       # Starts Vite dev server on http://localhost:5173 (proxies /api -> :4000)
```
Open `http://localhost:5173` in your browser.

### 3. Run the React Native (Expo) Mobile App
```bash
cd mobile
npm install
npm start         # Launches Expo DevTools
```
- **Android Emulator**: defaults to `http://10.0.2.2:4000/api`.
- **iOS Simulator**: defaults to `http://localhost:4000/api`.
- **Physical Device**: tap the user pill in the top-right (`Account & Server`) and set `http://<YOUR_LAN_IP>:4000/api`.

---

## Running Automated Tests

```bash
# Backend API integration, file import (.txt/.md/.docx), sharing & validation tests
cd backend
npm test

# Web UI component tests
cd web
npm test
```

---

## Deployment Path (Docker Compose / Cloud)

A production-ready multi-container stack is included via `docker-compose.yml`:

```bash
docker compose up --build -d
```

- **Web App (Nginx)**: `http://localhost:8080` (proxies `/api/*` to the backend container)
- **Backend API**: `http://localhost:4000`
- **MySQL 8.0**: `localhost:3306` with persistent named volumes (`mysql_data`, `uploads_data`)

For cloud deployment (e.g., Railway, Render, or Fly.io):
1. Provision a managed MySQL instance and set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` on the `backend` service (`backend/Dockerfile`).
2. Deploy `web` (`web/Dockerfile` or Vercel/Netlify) with `VITE_API_URL=https://<your-backend-domain>/api`.

---

## Architecture Note: What Was Prioritized & Why

1. **MySQL as Single Source of Truth with Repository Abstraction**
   - I modeled ownership (`documents.owner_id`), collaborator grants (`document_shares` with `UNIQUE(document_id, shared_with_user_id)` and `ENUM('view','edit')`), and attachments (`document_attachments`) relationally with foreign-key cascades.
   - All SQL queries sit behind a `DocumentRepository` interface (`MySqlDocumentRepository`), allowing fast deterministic integration tests via `InMemoryDocumentRepository` while keeping route/permission logic 100% exercised.

2. **Sanitized Rich-Text HTML (`content_html`) Over Complex OT/CRDT Sync**
   - Rather than adding heavy CRDT infrastructure out of scope for this milestone, I prioritized reliable formatting preservation (`h1`–`h3`, `strong`, `em`, `u`, `ul`, `ol`, `li`) with strict server-side sanitization (`sanitize-html`) before MySQL persistence, paired with a dual-column `content_text` extract for fast search and snippets.
   - This lets both the React `contentEditable` editor and the React Native `WebView` editor read and write the exact same HTML document format cleanly.

3. **Zero-Friction User Switching & Product-Relevant File Pipelines**
   - Seeded accounts (`Alice`, `Bob`, `Carol`, `Dave`) plus email registration let reviewers verify `Owner`, `Can Edit`, and `View Only` permissions across refreshes without OAuth setup friction, while enforcing authorization (`401`/`403`) on every backend endpoint.
   - Both document import (`.txt`, `.md`, `.docx` -> editable rich text) and document attachments are implemented with explicit extension and 5 MB size validation.
