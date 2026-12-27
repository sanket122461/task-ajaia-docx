# DocFlow — Submission Summary

## Included Deliverables
- **Source Code**:
  - `backend/` — Node.js, Express, TypeScript, MySQL2 REST API + Vitest integration tests
  - `web/` — React 18, TypeScript, Tailwind CSS, Vite web application + Vitest/RTL tests
  - `mobile/` — React Native + Expo TypeScript companion app
  - `docker-compose.yml`, `backend/Dockerfile`, `web/Dockerfile`, `web/nginx.conf` — Containerized deployment stack
- **Documentation**:
  - `README.md` — Local setup, supported file types, test commands, and Docker/cloud deployment instructions
  - `ARCHITECTURE.md` — Architecture note, tradeoffs, and next 2–4 hour roadmap
  - `AI_WORKFLOW.md` — AI-native workflow note
  - `WALKTHROUGH.txt` — Walkthrough video URL & 3–5 minute demo outline

## Live Deployment & Test Accounts
- **Live Deployment URL**: `<INSERT_YOUR_DEPLOYED_URL_HERE>` *(or run locally via `docker compose up --build -d` -> Web at `http://localhost:8080`, API at `http://localhost:4000`)*
- **Seeded Demo Accounts** (no password required; switchable in the top-right User Switcher):
  - `alice@docflow.dev` — **Alice Chen** (owns *Welcome to DocFlow* and *Q1 Product Roadmap*)
  - `bob@docflow.dev` — **Bob Patel** (owns *Engineering Architecture Notes*; has `Can Edit` on Alice's *Q1 Product Roadmap*)
  - `carol@docflow.dev` — **Carol Kim** (has `View Only` on Alice's *Q1 Product Roadmap*)
  - `dave@docflow.dev` — **Dave Rivera** (no initial shares — useful for testing unauthorized `403` isolation and granting new shares)

## Status: What Works vs. What Was Deprioritized
- **Working End-to-End**:
  - Create, rename, rich-text edit (Bold, Italic, Underline, H1–H3, Bulleted/Numbered lists), auto-save/manual save, search, and delete documents.
  - File import (`.txt`, `.md`, `.docx`, max 5 MB) into new or existing documents + document attachments (`.txt`, `.md`, `.docx`, `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`, max 5 MB).
  - Document ownership, sharing (`Can Edit` / `View Only`), permission updates, revocation, and clear UI distinction between **Owned by Me** and **Shared with Me**.
  - MySQL persistence across refreshes and server restarts.
  - React Native (Expo) mobile app sharing the same REST API.
- **Intentionally Deprioritized**:
  - Real-time multi-cursor WebSocket editing, inline comments, and OAuth/password authentication.
