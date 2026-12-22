# Pulse WhatsApp — Test Report

**Date**: 2026-12-22  
**Environment**: Windows 11 Home (Build 26300), Docker Desktop v4.103.0 (Engine `29.10.2`, Compose `v5.8.1`), Node.js `v26.13.1`, Evolution API `evoapicloud/evolution-api:v2.3.6`

---

## Status Summary

- **Codebase (Phases 1–6)**: **Complete**
- **Full Monorepo Build (`npm.cmd run build`)**: **PASS** (all 7 workspaces)
- **Automated Unit & Contract Tests (`npm.cmd test`)**: **27 / 27 PASS**
- **Live Docker Compose Stack (6 containers)**: **PASS — All 6 running & healthy** (`postgres`, `redis`, `evolution-api`, `api`, `worker`, `web`)
- **Live End-to-End API, Security & Failure Suite (`node scripts/qa-e2e.mjs`)**: **23 / 23 PASS**
- **Container Restart Resilience (`worker`, `api`, `redis`, `postgres`)**: **PASS** (auto-reconnected, `/api/v1/health` returned `ok` for DB, Redis & API)
- **Live Browser Dashboard QA (`http://localhost:5173`)**: **PASS** (all 8 screens + 3 Settings tabs verified, 0 failed network requests, 0 console errors)
- **Live Evolution API QR Scan & Test SIM Messaging**: **Ready for user QR scan** (click **WhatsApp Accounts → Scan QR**)
- **Live AI Provider (Anthropic / Gemini)**: **Ready for API key** in `.env` (`ANTHROPIC_API_KEY` or `GEMINI_API_KEY`)
- **Meta WhatsApp Cloud API**: **Not verified live** (contract-tested only; awaiting Meta approval & credentials)

---

## 1. Automated Unit & Contract Tests (`npm.cmd test`)

| # | Package | Scenario | Result |
|---|---------|----------|--------|
| 1 | `@pulse/shared` | Phone normalization (`+91` default, trunk `0` strip, JID strip, international, invalid rejections) | **PASS** |
| 2 | `@pulse/shared` | AES-256-GCM secret encrypt/decrypt & safe masking | **PASS** |
| 3 | `@pulse/shared` | HMAC-SHA256 signing, tampered body rejection, replay rejection (±5m) | **PASS** |
| 4 | `@pulse/shared` | IST (`Asia/Kolkata`) allowed sending hours & next-slot adjustment | **PASS** |
| 5 | `@pulse/shared` | Message template variable rendering & variant picker | **PASS** |
| 6 | `@pulse/whatsapp` | Evolution `messages.upsert` inbound parsing, group/status ignore | **PASS** |
| 7 | `@pulse/whatsapp` | Evolution `connection.update` event parsing | **PASS** |
| 8 | `@pulse/whatsapp` | Meta Cloud API GET webhook challenge, HMAC & template payload contract *(not verified live)* | **PASS** |
| 9 | `@pulse/ai` | Multilingual opt-out detection (EN / Hinglish / Hindi Devanagari) + word-boundary guard | **PASS** |
| 10 | `@pulse/ai` | Rule-based handoff & complaint detection | **PASS** |
| 11 | `@pulse/ai` | Hard discount cap enforcement | **PASS** |
| 12 | `@pulse/ai` | Grounded prompt builder & fenced JSON parser | **PASS** |
| 13 | `@pulse/api` | Auth guards (401), missing `X-API-Key` rejection, Meta GET check, 404 | **PASS** |

---

## 2. Live Docker Stack & Container Restart Checks

| Service | Image | Port | Status |
|---------|-------|------|--------|
| `postgres` | `postgres:16-alpine` | `5432` | Up (healthy) — restarted & recovered |
| `redis` | `redis:7-alpine` | `6379` | Up (healthy) — restarted & recovered |
| `evolution-api` | `evoapicloud/evolution-api:v2.3.6` | `8080` | Up (`HTTP - ON: 8080`) |
| `api` | `pulsewhatsapp-api` | `4000` | Up (healthy) — restarted & recovered |
| `worker` | `pulsewhatsapp-worker` | — | Up — restarted & recovered |
| `web` | `pulsewhatsapp-web` | `5173` | Up (`HTTP 200`) |

---

## 3. Live End-to-End QA (`node scripts/qa-e2e.mjs`) — 23 / 23 PASS

- Health check (DB + Redis + API) — `{"api":"ok","database":"ok","redis":"ok"}`
- Web dashboard SPA on `:5173` & Evolution API on `:8080`
- Wrong password rejected (401), Admin JWT login & `/auth/me`
- Create QA sandbox site, link Evolution account
- Bad HMAC signature rejected (401), expired replay timestamp rejected (401), invalid phone rejected (400)
- Valid signed cart ingested (201)
- Evolution webhook inbound message processed & duplicate webhook safely ignored
- Human handoff triggered on explicit customer request → Inbox shows `owner=human`
- Human agent reply stored in inbox (sandbox) → Hand back to AI works
- Order complete marks cart recovered & updates analytics revenue (`₹1,499`)
- Opt-out keyword (`STOP`) recorded instantly
- Per-site customer data deletion & QA site cleanup

---

## 4. Live Browser Dashboard Verification (`http://localhost:5173`)

Verified authenticated session (`admin@pulsewhatsapp.local`), **0 failed network requests**, **0 console errors**:
- **Analytics**: KPI cards, handoff alert banner, Recharts daily bar chart, per-site table
- **Inbox**: Two-pane shared inbox, customer/AI/human message bubbles, sandbox badges, takeover/reply controls
- **Carts**: Filters, search, 7-column table
- **Sites**: Demo Store card, API key prefix, sandbox badge, sending hours, action buttons
- **WhatsApp Accounts**: Demo Evolution Account card, safety controls, **Scan QR** button
- **Sequences**: 3 editable follow-up steps with variants, discounts, and WhatsApp Live Preview
- **Brand & Knowledge**: All 6 AI grounding fields populated
- **Settings**: AI & General, Users & Roles, and AI Logs tabs all verified
