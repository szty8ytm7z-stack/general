const http = require("http");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 5178);
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "scope2026";
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH || "";
const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MS || 1000 * 60 * 60 * 8);
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "scopes.json");
const AUDIT_FILE = path.join(DATA_DIR, "audit.log");
const BACKUP_DIR = path.join(DATA_DIR, "backups");
const sessions = new Map();

const sampleScopes = [
  {
    id: "sample-1",
    company: "Harbour Build Pte Ltd",
    address: "1 Raffles Place, Singapore 048616",
    scope: "Facade inspection, access planning, and staged repair works for a commercial tower.",
    status: "Active",
    value: 285000,
    lat: 1.2833,
    lng: 103.8519,
  },
  {
    id: "sample-2",
    company: "Northlink Systems",
    address: "31 Woodlands Close, Singapore 737855",
    scope: "Data cabling, server room upgrades, and handover documentation for industrial tenants.",
    status: "Planning",
    value: 96000,
    lat: 1.4397,
    lng: 103.7889,
  },
  {
    id: "sample-3",
    company: "East Coast Facilities",
    address: "11 Marine Parade Central, Singapore 449049",
    scope: "Preventive maintenance route for retail assets, including monthly reporting.",
    status: "Active",
    value: 142000,
    lat: 1.3039,
    lng: 103.9122,
  },
  {
    id: "sample-4",
    company: "Jurong Process Group",
    address: "2 International Business Park, Singapore 609930",
    scope: "M&E replacement package awaiting client permit approval.",
    status: "On hold",
    value: 415000,
    lat: 1.3265,
    lng: 103.7069,
  },
];

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (url.pathname === "/api/login" && request.method === "POST") {
      return handleLogin(request, response);
    }

    if (url.pathname === "/api/health" && request.method === "GET") {
      return sendJson(response, { ok: true, scopes: (await readScopes()).length });
    }

    if (url.pathname === "/api/scopes" && request.method === "GET") {
      return sendJson(response, await readScopes());
    }

    if (url.pathname === "/api/scopes/export.csv" && request.method === "GET") {
      if (!isAuthenticated(request)) return sendJson(response, { error: "Unauthorized" }, 401);
      return sendText(response, scopesToCsv(await readScopes()), "text/csv; charset=utf-8", {
        "Content-Disposition": 'attachment; filename="sankyu-scopes.csv"',
      });
    }

    if (url.pathname === "/api/scopes" && request.method === "PUT") {
      if (!isAuthenticated(request)) return sendJson(response, { error: "Unauthorized" }, 401);
      const scopes = (await readBody(request)).map(normalizeScope).filter(Boolean);
      await writeScopes(scopes);
      await audit(request, "bulk_update", { count: scopes.length });
      return sendJson(response, scopes);
    }

    const scopeMatch = url.pathname.match(/^\/api\/scopes\/([^/]+)$/);
    if (scopeMatch && request.method === "PUT") {
      if (!isAuthenticated(request)) return sendJson(response, { error: "Unauthorized" }, 401);
      const id = decodeURIComponent(scopeMatch[1]);
      const updated = normalizeScope({ ...(await readBody(request)), id });
      if (!updated) return sendJson(response, { error: "Invalid scope" }, 400);
      const scopes = await readScopes();
      const index = scopes.findIndex((scope) => scope.id === id);
      if (index === -1) return sendJson(response, { error: "Not found" }, 404);
      scopes[index] = updated;
      await writeScopes(scopes);
      await audit(request, "update_scope", { id, company: updated.company });
      return sendJson(response, updated);
    }

    if (scopeMatch && request.method === "DELETE") {
      if (!isAuthenticated(request)) return sendJson(response, { error: "Unauthorized" }, 401);
      const id = decodeURIComponent(scopeMatch[1]);
      const scopes = (await readScopes()).filter((scope) => scope.id !== id);
      await writeScopes(scopes);
      await audit(request, "delete_scope", { id });
      return sendJson(response, { ok: true });
    }

    return serveStatic(url.pathname, response);
  } catch (error) {
    console.error(error);
    return sendJson(response, { error: "Server error" }, 500);
  }
});

server.listen(PORT, () => {
  console.log(`Sankyu scope map running on http://localhost:${PORT}`);
});

async function handleLogin(request, response) {
  const { username, password } = await readBody(request);
  if (username !== ADMIN_USERNAME || !(await verifyPassword(password))) {
    await audit(request, "login_failed", { username });
    return sendJson(response, { error: "Invalid credentials" }, 401);
  }

  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, Date.now() + SESSION_TTL_MS);
  await audit(request, "login_success", { username });
  return sendJson(response, { token, expiresInMs: SESSION_TTL_MS });
}

async function serveStatic(urlPath, response) {
  const cleanPath = urlPath === "/" ? "/index.html" : decodeURIComponent(urlPath);
  const filePath = path.normalize(path.join(ROOT, cleanPath));

  if (!filePath.startsWith(ROOT)) {
    response.writeHead(403);
    return response.end("Forbidden");
  }

  try {
    const data = await fs.readFile(filePath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    response.end(data);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
}

async function readScopes() {
  await ensureDataFile();
  const raw = await fs.readFile(DATA_FILE, "utf8");
  return JSON.parse(raw).map(normalizeScope).filter(Boolean);
}

async function writeScopes(scopes) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await backupScopes();
  await fs.writeFile(DATA_FILE, `${JSON.stringify(scopes, null, 2)}\n`);
}

async function ensureDataFile() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await writeScopes(sampleScopes);
  }
}

function normalizeScope(scope) {
  const company = String(scope.company || "").trim();
  const normalized = {
    id: String(scope.id || crypto.randomUUID()),
    company,
    address: String(scope.address || "Address not provided").trim(),
    scope: String(scope.scope || "").trim(),
    status: normalizeStatus(scope.status),
    value: Number(scope.value || 0),
    lat: Number(scope.lat),
    lng: Number(scope.lng),
  };

  if (!normalized.company || !normalized.scope || !isSingaporeCoordinate(normalized.lat, normalized.lng)) {
    return null;
  }

  return normalized;
}

function normalizeStatus(status) {
  const raw = String(status || "").trim().toLowerCase();
  return ["Planning", "Active", "On hold"].find((item) => item.toLowerCase() === raw) || "Planning";
}

function isSingaporeCoordinate(lat, lng) {
  return lat >= 1.1 && lat <= 1.5 && lng >= 103.5 && lng <= 104.1;
}

function isAuthenticated(request) {
  cleanupSessions();
  const header = request.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const expiresAt = sessions.get(token);
  if (!expiresAt || expiresAt < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function sendJson(response, data, status = 200) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(data));
}

function sendText(response, data, contentType, headers = {}) {
  response.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    ...headers,
  });
  response.end(data);
}

async function verifyPassword(password) {
  if (!ADMIN_PASSWORD_HASH) return password === ADMIN_PASSWORD;
  const [salt, expected] = ADMIN_PASSWORD_HASH.split(":");
  if (!salt || !expected) return false;
  const actual = await scrypt(password, salt);
  const actualBuffer = Buffer.from(actual, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");
  return actualBuffer.length === expectedBuffer.length && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

function scrypt(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key.toString("hex"));
    });
  });
}

function cleanupSessions() {
  const now = Date.now();
  for (const [token, expiresAt] of sessions) {
    if (expiresAt < now) sessions.delete(token);
  }
}

async function backupScopes() {
  try {
    await fs.access(DATA_FILE);
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    await fs.copyFile(DATA_FILE, path.join(BACKUP_DIR, `scopes-${stamp}.json`));
  } catch {
    // No existing data yet.
  }
}

async function audit(request, action, detail = {}) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const entry = {
    at: new Date().toISOString(),
    action,
    ip: request.headers["x-forwarded-for"] || request.socket.remoteAddress,
    detail,
  };
  await fs.appendFile(AUDIT_FILE, `${JSON.stringify(entry)}\n`);
}

function scopesToCsv(scopes) {
  const rows = [["company", "address", "scope", "status", "value", "lat", "lng"]];
  scopes.forEach((scope) => {
    rows.push([scope.company, scope.address, scope.scope, scope.status, scope.value, scope.lat, scope.lng]);
  });
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
