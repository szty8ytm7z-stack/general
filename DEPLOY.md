# SANKYU Engineering Scope Map Deployment

This folder is now a cloud-ready Node app with a shared API, admin authentication,
audit log, backups, CSV export, and configurable persistent storage.

## Local Run

```bash
cd outputs
npm start
```

Open:

- Public map: `http://localhost:5178`
- Admin page: `http://localhost:5178/admin.html`

## Admin Credentials

Set these environment variables on the cloud server:

```bash
ADMIN_USERNAME=admin
ADMIN_PASSWORD=change-this-password
DATA_DIR=/var/data
```

If not set, the app uses:

```bash
admin / scope2026
```

For stronger security, use `ADMIN_PASSWORD_HASH` instead of `ADMIN_PASSWORD`.
The hash format is:

```text
salt:scrypt_hash_hex
```

## Render/Railway/Fly Setup

Use these settings:

- Root directory: `outputs`
- Build command: leave blank, or `npm install`
- Start command: `npm start`
- Runtime: Node.js 18 or newer
- Persistent disk / volume path: set `DATA_DIR` to the mounted path

For Render, `render.yaml` is included. It configures a web service and a 1GB
persistent disk mounted at `/var/data`.

## Docker Setup

```bash
cd outputs
docker build -t sankyu-scope-map .
docker run -p 5178:5178 -e ADMIN_PASSWORD=change-this-password -v sankyu_scope_data:/data sankyu-scope-map
```

## Shared Data

Scopes are stored in:

```text
$DATA_DIR/scopes.json
```

For production, use a host with persistent storage. Without persistent disk/storage, uploaded scopes can reset when the server restarts or redeploys.

The app also writes:

```text
$DATA_DIR/audit.log
$DATA_DIR/backups/
```

## API

- `GET /api/health`
- `GET /api/scopes`
- `POST /api/login`
- `PUT /api/scopes`
- `PUT /api/scopes/:id`
- `DELETE /api/scopes/:id`
- `GET /api/scopes/export.csv`

## CSV Format

```csv
company,address,scope,status,value,lat,lng
"Example Pte Ltd","10 Anson Road, Singapore 079903","Electrical inspection",Active,120000,1.30000,103.85000
```

Valid statuses:

- `Planning`
- `Active`
- `On hold`
