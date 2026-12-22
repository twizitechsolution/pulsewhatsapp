# Architecture Decision Records (ADRs)

This document captures the key technical decisions made while building **Pulse WhatsApp**.

## ADR-001: Monorepo with npm Workspaces
- **Decision**: Use a single npm workspaces monorepo (`packages/*`, `apps/*`).
- **Rationale**: Shared types, Zod schemas, phone normalization, encryption helpers, Prisma client, WhatsApp providers, and AI engine live in internal packages and are reused identically by both `apps/api` and `apps/worker`. Zero drift between API and worker logic.

## ADR-002: Express + TypeScript Modular Backend (over NestJS)
- **Decision**: Use Express 4 with TypeScript and strict module boundaries (`routes → controller → service → db`).
- **Rationale**: Fast startup, minimal boilerplate, straightforward middleware ordering for raw-body HMAC verification and rate limiting, easy debugging, and strong typing via Zod schemas.

## ADR-003: PostgreSQL + Prisma ORM with Strict `site_id` Tenant Scoping
- **Decision**: Use PostgreSQL 16 with Prisma ORM and UUID primary keys on all tables.
- **Rationale**: Strong relational integrity, atomic transactions, rich indexing on `(site_id, phone)`, `(site_id, status)`, and `scheduled_for`, and versioned migrations. Every site-owned record carries `site_id` and every query filters by `site_id` to prevent cross-tenant leakage.

## ADR-004: Redis + BullMQ Separate Worker Process
- **Decision**: Run `apps/worker` as a dedicated container/process backed by Redis + BullMQ.
- **Rationale**: Decouples webhook ingestion latency from delayed abandonment timers, pull polling, AI LLM calls, and rate-limited WhatsApp sending. Supports exponential backoff retries, concurrency control, and graceful restarts without losing jobs.

## ADR-005: Deterministic Idempotency Keys for Outbound Messages
- **Decision**: Every `scheduled_messages` row has a unique `idempotency_key` (e.g., `cart:{cartId}:step:{stepId}:attempt:seq`). Workers atomically claim a row via conditional DB update (`status: 'pending' -> 'sending'`) inside a transaction before calling the WhatsApp provider.
- **Rationale**: Guarantees at-most-once delivery even across duplicate webhooks, BullMQ retries, or mid-sequence worker restarts.

## ADR-006: Provider Abstraction for WhatsApp (`Evolution` & `Cloud API`)
- **Decision**: Implement a unified `WhatsAppProvider` interface in `packages/whatsapp` with two concrete implementations: `EvolutionProvider` and `CloudApiProvider`.
- **Rationale**: Switching a WhatsApp account from Evolution API to official Meta Cloud API requires only changing the account's `provider` and credentials in the admin panel — zero code changes.

## ADR-007: Encryption at Rest for Secrets
- **Decision**: Encrypt per-site API webhook secrets, Evolution API keys, Meta access tokens, and runtime AI API keys using AES-256-GCM keyed by `ENCRYPTION_KEY` (32-byte hex env var). Site push API keys are stored hashed (SHA-256) with a non-secret display prefix (`pw_live_xxxx...`).
- **Rationale**: Full API keys are never stored in plaintext or written to logs. Secrets can be rotated from the dashboard.

## ADR-008: HMAC-SHA256 + Timestamp Replay Protection on Push API
- **Decision**: Push endpoints (`/api/v1/ingest/cart`, `/api/v1/ingest/order-complete`) require:
  - `X-API-Key`: site API key
  - `X-Timestamp`: Unix epoch seconds (rejected if older than ±5 minutes)
  - `X-Signature`: `hex(HMAC-SHA256(webhookSecret, `${timestamp}.${rawBody}`))`
- **Rationale**: Prevents unauthorized injection, tampering, and replay attacks while remaining simple to implement in any language (under 15 lines of code).

## ADR-009: Swappable AI Engine (Anthropic Claude Haiku Default)
- **Decision**: Abstract LLM calls behind `AIProvider` in `packages/ai`, supporting:
  - `anthropic` (`claude-3-5-haiku-latest` default, `claude-3-5-sonnet-latest` selectable)
  - `gemini` (`gemini-2.0-flash` selectable)
- **Rationale**: Keeps the conversation engine vendor-neutral and configurable at runtime via environment variables or the admin Settings screen.

## ADR-010: Safety Controls & Circuit Breaker for Unofficial WhatsApp (Evolution)
- **Decision**: Enforce configurable random delay (`8–25s` default), daily sending cap per account, timezone-aware allowed sending hours (`Asia/Kolkata` default, `09:00–21:00`), randomized text variants with personalization, and an automatic pause when consecutive sending errors exceed a threshold (default 5 in a rolling window).
- **Rationale**: Reduces ban risk on Evolution API accounts while protecting customers from night-time messages.

## ADR-011: React + Vite + Tailwind CSS Admin Dashboard
- **Decision**: Use React 18, Vite, TypeScript, Tailwind CSS, Lucide icons, and Recharts, served by Nginx in production Docker Compose with `/api` proxied to `apps/api`.
- **Rationale**: Lightweight, snappy SPA, fast Docker builds, zero SSR complexity for an authenticated internal admin dashboard.

## ADR-012: Caddy Reverse Proxy Template for Production HTTPS
- **Decision**: Include `infra/Caddyfile` for automatic TLS via Let's Encrypt on a dedicated Linux server, while exposing clean local ports in `docker-compose.yml` for local testing.
- **Rationale**: One-line domain configuration gives full HTTPS on production servers.
