# Pulse WhatsApp — Executive Dashboard Redesign Plan

**Prepared by**: Principal Product Designer & Frontend Architect  
**Reference Benchmark**: *Page Banao* (`PulsePage`) Editorial SaaS Design System  
**Goal**: Elevate Pulse WhatsApp from a functional admin panel into a cohesive, flagship-grade, multi-tenant WhatsApp commerce platform.

---

## 1. Visual Identity & Design Tokens

Directly adopting the refined editorial rhythm of **Page Banao** — warm neutral surfaces, crisp 1px architectural borders, generous breathing room, and dual Light/Dark themes — adapted with **Pulse WhatsApp's** signature Emerald-Teal palette:

| Token | Light Mode | Dark Mode | Usage |
|-------|------------|-----------|-------|
| `--pw-bg` | `#f8f7f3` | `#0c0c0e` | Global canvas background |
| `--pw-surface` | `#ffffff` | `#141417` | Cards, sidebar, header, modals |
| `--pw-surface-subtle` | `#faf9f6` | `#1c1c21` | Table headers, nested panels, badges |
| `--pw-ink` | `#18181b` | `#f4f4f5` | Primary headings & high-contrast copy |
| `--pw-ink-secondary` | `#3f3f46` | `#d4d4d8` | Body text & inactive nav items |
| `--pw-muted` | `#64748b` | `#94a3b8` | Labels, timestamps, metadata |
| `--pw-border` | `#e6e4dd` | `#27272a` | Structural 1px dividers & card outlines |
| `--pw-border-strong` | `#d4d1c7` | `#3f3f46` | Input borders & focused elements |
| `--pw-accent` | `#059669` | `#10b981` | Primary brand actions, active nav states |
| `--pw-accent-hover` | `#047857` | `#059669` | Hover state for primary buttons |
| `--pw-accent-soft` | `#ecfdf5` | `rgba(16,185,129,0.14)` | Active nav pill & emerald highlight tints |
| `--pw-accent-border` | `#a7f3d0` | `rgba(16,185,129,0.35)` | Active nav border & selected card ring |

### Typography
- **Display & Headings (`h1–h4`)**: `Manrope` (`600 / 700 / 800`, tight tracking `-0.025em`)
- **UI & Data Body**: `Inter` (`400 / 500 / 600`) with `font-variant-numeric: tabular-nums` on every currency value, KPI counter, phone number, and timestamp so columns align vertically like a financial terminal.

---

## 2. Information Architecture & Shell Upgrade

Modelled directly on Page Banao's `AppShell`:
- **Sticky Left Sidebar (`248px`)** with crisp grouped navigation:
  1. **Workspace**: Overview (`Analytics`), Shared Inbox (with live count badge), Abandoned Carts (with active badge), Sites
  2. **Automation**: WhatsApp Accounts (with status dot), Sequences, Brand & Knowledge
  3. **Developer & System**: Integration Guide (copy-paste SDK inside the app!), Settings & AI Logs
- **Bottom Capacity & Health Card**: Real-time daily WhatsApp sending cap progress bar (`sentToday / dailyCap`), connected account count, and live API status dot.
- **Sticky Frosted Topbar (`60px`)**:
  - Contextual breadcrumb (`Workspace / <Page Name>`)
  - **`Ctrl+K` Command Palette** to jump to any page or quick action
  - **Notification Bell Popover** for unread handoffs, disconnections & error spikes
  - **Persistent Light/Dark Theme Toggle** (`localStorage: pw_theme`)
  - Primary **`+ Add Site`** quick-action button

---

## 3. Screen-by-Screen Elevation

1. **Split-Screen Login (`AuthPageLayout`)**: Left editorial brand panel with bespoke Pulse WhatsApp logo, value propositions, live security/encryption trust badges, and copyright; right centered authentication card on warm canvas.
2. **Analytics Overview**: Executive header with quick date pills (`7D / 30D / 90D`), site switcher, CSV export button, 4-column high-craft KPI cards with icon badges, sleek **Recharts Area + Bar composite visualization**, and a financial-grade **Performance by Site** table.
3. **Shared Inbox**: Clean two-pane messaging workspace with search, AI/Human filter tabs, avatar initials with online/owner dot, rich WhatsApp message bubbles with delivery ticks, side-by-side **Cart Context Banner**, instant takeover/handback, and one-click quick replies.
4. **Abandoned Carts**: Filter pills by status, search bar, CSV export, crisp tabular layout with item previews, consent badges, and a slide-over **Timeline Drawer** showing every item, scheduled step, and recovery action.
5. **Sites**: Rich tenant cards showing status indicator, provider badge, masked API key prefix with copy button, IST sending window gauge, sandbox toggle indicator, and quick actions (Edit, Pause/Resume, Test Msg, Rotate Keys, Pull Now).
6. **WhatsApp Accounts**: Visual provider cards differentiating **Evolution API (QR)** vs **Meta Cloud API**, circular/radial capacity gauge (`sentToday / dailyCap`), safety delay badges, live status refresh, and an elevated **Scan QR Modal** with step-by-step phone instructions.
7. **Sequences**: Split editor with numbered step timeline connectors on the left and a realistic **iPhone/WhatsApp Live Mockup Frame** on the right that updates instantaneously as you type.
8. **Brand & Knowledge**: Structured 2-column knowledge studio with character counts and AI grounding tips so non-technical store owners know exactly what makes the AI perform best.
9. **Integration Guide (New Page)**: Copy-paste Node.js, cURL, and Webhook verification snippets pre-populated with your live API URL and selected site info.
10. **Settings & AI Logs**: Tabbed studio for AI Provider switcher (Claude Haiku/Sonnet/Gemini Flash visual selector cards), encrypted API keys, multilingual opt-out chips, team management, and inspectable AI request/response logs.

---

## 4. Reusable UI Primitives (`apps/web/src/components/ui/`)
- `primitives.tsx`: `Button`, `Card`, `Badge`, `Input`, `Select`, `Textarea`, `EmptyState`, `KpiCard`
- `BrandLogo.tsx`: Renders our bespoke generated Pulse WhatsApp app icon (`brand-logo.jpg`) + crisp wordmark
- `ToastProvider.tsx`: Global toast notifications (success, error, info) with smooth dismissal
- `CommandPalette.tsx`: Keyboard-driven (`Ctrl+K`) navigation & quick actions
