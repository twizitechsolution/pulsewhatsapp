# Pulse WhatsApp

Production-ready, multi-tenant WhatsApp abandoned cart recovery and AI conversation platform.

## Features
- **Multi-Tenant Sites**: Manage unlimited e-commerce websites with isolated API keys, HMAC webhook secrets, sequences, brand knowledge, and customer data.
- **Swappable WhatsApp Providers**:
  - **Evolution API** (self-hosted QR-code gateway) with anti-ban controls (random delays, daily cap, IST sending hours, message variants, error-spike circuit breaker).
  - **Meta WhatsApp Cloud API** (official Graph API v21.0) with template messaging outside the 24-hour customer window and free-form replies inside it.
- **Push & Pull Integration**: HMAC-SHA256 signed REST API with timestamp replay protection, plus scheduled Pull polling with configurable field mapping.
- **AI Conversation Engine**: Swappable between **Anthropic Claude Haiku** (default), **Claude Sonnet**, and **Google Gemini Flash**. Grounded in each site's brand voice, product summary, policies, FAQ, and exact cart contents. Multilingual (English, Hindi, Hinglish), hard discount cap, instant opt-out detection, and automatic human handoff.
- **Shared Inbox**: View and reply to all customer threads with clear **AI / Human** ownership badges, takeover, and handback controls.
- **Analytics & Alerts**: KPI cards, daily recovery charts, per-site performance table, estimated message costs, and disconnect/handoff/error-spike alerts.
- **Sandbox Mode**: Test full sequences and inbox flows safely without messaging real customers.

## Quick Start (Docker Compose)

1. **Copy environment config**:
   ```bash
   cp .env.example .env
   ```
   Update strong values for `POSTGRES_PASSWORD`, `JWT_SECRET`, `ENCRYPTION_KEY` (64-char hex), `EVOLUTION_API_KEY`, and optionally `ANTHROPIC_API_KEY` or `GEMINI_API_KEY`.

2. **Start the full stack**:
   ```bash
   docker compose up -d --build
   ```

3. **Seed the admin account and demo sandbox site**:
   ```bash
   docker compose exec api npm run seed --workspace=packages/db
   ```

4. **Open the Admin Dashboard**:
   - Dashboard: `http://localhost:5173`
   - API Health: `http://localhost:4000/api/v1/health`
   - Evolution API: `http://localhost:8080`
   - Default seeded login: `admin@pulsewhatsapp.local` / `ChangeMe123!` (change immediately!)

## Local Development (Without Docker)

```bash
npm install
npm run build
npm test
```

## Documentation
- [aaPanel Production Deployment Guide](docs/AAPANEL_DEPLOY.md)
- [Architecture Decisions](docs/ARCHITECTURE_DECISIONS.md)
- [Design System Plan](docs/DESIGN_SYSTEM_PLAN.md)
- [Website Integration Guide](docs/INTEGRATION_GUIDE.md)
- [Test Report](docs/TEST_REPORT.md)
