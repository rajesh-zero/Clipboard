# Deploying Easyclip to Hostinger Node.js Web Hosting

Easyclip is built as a single-process Node.js (>=20) + Express monolith serving both `/api/*` and the compiled React SPA (`client/dist/`), backed by MySQL 8 / MariaDB 10.x.

## 1. Create the Database in hPanel
1. Open **Databases -> Management** in Hostinger hPanel.
2. Create a new MySQL/MariaDB database and user, and note:
   - `DB_HOST` (usually `127.0.0.1` or `localhost`)
   - `DB_PORT` (`3306`)
   - `DB_NAME`
   - `DB_USER`
   - `DB_PASSWORD`
3. Optional: You can import `database/schema.sql` via phpMyAdmin, or leave `AUTO_INIT_SCHEMA=true` so the server initializes and migrates tables automatically on boot.

## 2. Package the Deployment Archive
Run this command from the project root so `package.json` is directly at the root of `easyclip-hostinger.zip`:

```bash
zip -r easyclip-hostinger.zip . \
  -x "node_modules/*" \
  -x "client/node_modules/*" \
  -x "client/dist/*" \
  -x "uploads/*" \
  -x ".git/*" \
  -x ".env" \
  -x ".env.local" \
  -x ".env.production" \
  -x "*.env" \
  -x "*.zip" \
  -x "*.log" \
  -x "**/.DS_Store"
```

Verify `package.json` is at the archive root:

```bash
unzip -l easyclip-hostinger.zip | head -n 15
```

## 3. Configure Hostinger Node.js App
1. Upload and extract `easyclip-hostinger.zip` (or connect your Git repository) in Hostinger's **Node.js Web App** panel.
2. Set:
   - **Node.js Version:** `20.x` or `22.x`
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
3. Add these environment variables in hPanel:
   - `NODE_ENV=production`
   - `DB_HOST=127.0.0.1`
   - `DB_PORT=3306`
   - `DB_NAME=<your_db_name>`
   - `DB_USER=<your_db_user>`
   - `DB_PASSWORD=<your_db_password>`
   - `AUTO_INIT_SCHEMA=true`
   - `JWT_SECRET=<generate a random 32+ character string, e.g. openssl rand -hex 32>`
   - `JWT_EXPIRES_IN=30d`
   - `COOKIE_SECURE=true` (when served over HTTPS)
   - `ALLOW_REGISTRATION=true` (set to `false` after creating your accounts if you want a private clipboard)
   - `UPLOAD_MAX_BYTES=5242880` (5 MB image upload limit stored in MySQL `LONGBLOB`)

> Do not hardcode `PORT` in hPanel unless requested; Hostinger injects `PORT` dynamically and the server binds to `process.env.PORT || 8080`.

## 4. Verify Deployment
Visit `https://your-domain.com/api/health` and confirm it returns:

```json
{"status":"ok","database":"connected"}
```
