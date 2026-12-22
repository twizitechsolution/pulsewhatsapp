# Pulse WhatsApp — Production Deployment Guide (aaPanel)

Step-by-step guide to deploy **Pulse WhatsApp** from GitHub onto a dedicated Linux server managed with **aaPanel**.

---

## Step 1: Server Prerequisites (in aaPanel)
1. Log in to your **aaPanel** dashboard.
2. Go to **App Store** → search and install:
   - **Docker Manager** (installs Docker Engine + Docker Compose v2)
   - **Nginx** (for reverse proxy + HTTPS SSL)
3. Point your subdomain DNS (A record) to your server IP:
   - Example: `pulse.yourdomain.com` → `YOUR_SERVER_IP`

---

## Step 2: Clone Repository from GitHub
Open **aaPanel → Terminal** (or SSH into your server as root/sudo):

```bash
mkdir -p /www/wwwroot/pulsewhatsapp
cd /www/wwwroot/pulsewhatsapp
git clone https://github.com/twizitechsolution/pulsewhatsapp.git .
```

*(If the repo is private, create a GitHub Personal Access Token with `repo` scope and clone using `https://<TOKEN>@github.com/twizitechsolution/pulsewhatsapp.git`.)*

---

## Step 3: Create Production `.env` with Strong Secrets
```bash
cp .env.example .env
```

Generate fresh secrets directly on the server:
```bash
echo "JWT_SECRET=$(openssl rand -hex 32)"
echo "ENCRYPTION_KEY=$(openssl rand -hex 32)"
echo "POSTGRES_PASSWORD=$(openssl rand -hex 20)"
echo "EVOLUTION_API_KEY=$(openssl rand -hex 24)"
echo "EVOLUTION_WEBHOOK_SECRET=$(openssl rand -hex 24)"
echo "META_WEBHOOK_VERIFY_TOKEN=$(openssl rand -hex 16)"
```

Edit `.env` (`nano .env`) and fill in:
- `APP_BASE_URL=https://pulse.yourdomain.com`
- `WEB_BASE_URL=https://pulse.yourdomain.com`
- `EVOLUTION_SERVER_URL=https://pulse.yourdomain.com`
- All generated secrets above (make sure `DATABASE_URL` uses the same `POSTGRES_PASSWORD`)
- `SEED_ADMIN_EMAIL=your-real-email@yourdomain.com`
- `SEED_ADMIN_PASSWORD=YourStrongPassword@2026` (min 10 characters)
- `SEED_DEMO_DATA=false` *(production mode — no demo store created)*
- Optional: `ANTHROPIC_API_KEY=` or `GEMINI_API_KEY=` (you can also set these later in the dashboard Settings screen)

---

## Step 4: Build & Start the Production Stack
Use `docker-compose.prod.yml` so Postgres (`5432`), Redis (`6379`), and Evolution (`8080`) stay bound **only to `127.0.0.1`** (never exposed publicly):

```bash
cd /www/wwwroot/pulsewhatsapp
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Verify all 6 containers are healthy:
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
curl http://127.0.0.1:4000/api/v1/health
```
Expected response: `{"status":"ok","checks":{"api":"ok","database":"ok","redis":"ok"}}`.

---

## Step 5: Seed Your Production Admin Account
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec api node packages/db/dist/seed.js
```

This creates **only** your admin user and default app settings (no demo site).

---

## Step 6: Configure Nginx Reverse Proxy + SSL in aaPanel
1. Go to **aaPanel → Website → Add site**.
2. Enter domain: `pulse.yourdomain.com` (PHP version: **Pure Static**).
3. Click the site name → **SSL → Let's Encrypt** → select `pulse.yourdomain.com` → **Apply**, then enable **Force HTTPS**.
4. Go to **Config** (Nginx config editor) and add these `location` blocks inside the `server { ... }` block:

```nginx
    # API backend
    location /api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    # React Admin Dashboard
    location / {
        proxy_pass http://127.0.0.1:5173;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
```

5. Save and **reload Nginx**.

---

## Step 7: First Login & Live Setup
1. Open `https://pulse.yourdomain.com/login` and log in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.
2. Go to **WhatsApp Accounts → Add Account** → choose **Evolution API** → click **Scan QR** with your WhatsApp business/test phone.
3. Go to **Sites → Add Site** → configure your first e-commerce site, copy the one-time **API Key** & **Webhook Secret**, link your WhatsApp account.
4. Go to **Integration Guide** inside the dashboard for the ready copy-paste Node.js/cURL snippet to connect your site.
5. Keep **Sandbox Mode ON** for your first end-to-end test, then switch it **OFF** when ready for live customers.

---

## Updating Later from GitHub
Whenever new code is pushed to `main`:

```bash
cd /www/wwwroot/pulsewhatsapp
git pull origin main
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

## Database Backup Command
```bash
docker compose exec -T postgres pg_dump -U pulse pulse_whatsapp > backup_$(date +%F).sql
```
