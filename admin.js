const STORAGE_KEY = "sg-scope-map-items-v1";
const SESSION_KEY = "sg-scope-admin-session";
const API_SCOPES_URL = "/api/scopes";
const API_EXPORT_URL = "/api/scopes/export.csv";
const API_LOGIN_URL = "/api/login";
const VALID_STATUSES = ["Planning", "Active", "On hold"];
const DEFAULT_ADDRESSES = {
  "Harbour Build Pte Ltd": "1 Raffles Place, Singapore 048616",
  "Northlink Systems": "31 Woodlands Close, Singapore 737855",
  "East Coast Facilities": "11 Marine Parade Central, Singapore 449049",
  "Jurong Process Group": "2 International Business Park, Singapore 609930",
};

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

const state = {
  scopes: [],
  selectedId: null,
};

const elements = {
  loginView: document.querySelector("#loginView"),
  adminView: document.querySelector("#adminView"),
  loginForm: document.querySelector("#loginForm"),
  loginStatus: document.querySelector("#loginStatus"),
  username: document.querySelector("#usernameInput"),
  password: document.querySelector("#passwordInput"),
  logout: document.querySelector("#logoutButton"),
  export: document.querySelector("#exportButton"),
  csv: document.querySelector("#csvInput"),
  importMode: document.querySelector("#importMode"),
  importStatus: document.querySelector("#importStatus"),
  template: document.querySelector("#templateButton"),
  list: document.querySelector("#adminList"),
  count: document.querySelector("#adminCount"),
  editStatus: document.querySelector("#editStatus"),
  form: document.querySelector("#editForm"),
  deleteScope: document.querySelector("#deleteScopeButton"),
  editId: document.querySelector("#editId"),
  company: document.querySelector("#companyInput"),
  address: document.querySelector("#addressInput"),
  scope: document.querySelector("#scopeInput"),
  status: document.querySelector("#statusInput"),
  value: document.querySelector("#valueInput"),
  lat: document.querySelector("#latInput"),
  lng: document.querySelector("#lngInput"),
};

init();

async function init() {
  state.scopes = await fetchScopes();
  if (!state.scopes.length) state.scopes = sampleScopes.map((scope) => ({ ...scope }));
  bindEvents();
  await setAuthenticated(Boolean(getToken()));
}

function bindEvents() {
  elements.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const username = elements.username.value.trim();
    const password = elements.password.value;

    try {
      const response = await fetch(API_LOGIN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!response.ok) throw new Error("Invalid login");
      const data = await response.json();
      sessionStorage.setItem(SESSION_KEY, data.token);
      elements.loginForm.reset();
      elements.loginStatus.textContent = "";
      await setAuthenticated(true);
      return;
    } catch {
      elements.loginStatus.textContent = "Invalid admin credentials.";
    }
  });

  elements.logout.addEventListener("click", () => {
    sessionStorage.removeItem(SESSION_KEY);
    setAuthenticated(false);
  });

  elements.export.addEventListener("click", exportCsv);
  elements.csv.addEventListener("change", importCsv);
  elements.template.addEventListener("click", downloadTemplate);
  elements.form.addEventListener("submit", saveEditedScope);
  elements.deleteScope.addEventListener("click", deleteSelectedScope);
}

async function setAuthenticated(isAuthenticated) {
  elements.loginView.classList.toggle("is-hidden", isAuthenticated);
  elements.adminView.classList.toggle("is-hidden", !isAuthenticated);
  if (isAuthenticated) {
    state.scopes = await fetchScopes();
    renderAdmin();
  }
}

function renderAdmin() {
  elements.list.textContent = "";
  elements.count.textContent = `${state.scopes.length} scopes`;

  state.scopes.forEach((scope) => {
    const card = document.createElement("article");
    const head = document.createElement("div");
    const wrap = document.createElement("div");
    const title = document.createElement("h3");
    const location = document.createElement("p");
    const status = document.createElement("span");
    const text = document.createElement("p");
    const meta = document.createElement("div");
    const value = document.createElement("span");
    const edit = document.createElement("button");

    card.className = "scope-card";
    card.classList.toggle("is-selected", state.selectedId === scope.id);
    head.className = "card-head";
    location.className = "scope-location";
    status.className = `status-pill ${statusToClass(scope.status)}`;
    text.className = "scope-text";
    meta.className = "card-meta";
    value.className = "scope-value";
    edit.className = "locate-button";
    edit.type = "button";

    title.textContent = scope.company;
    location.textContent = `${scope.lat.toFixed(5)}, ${scope.lng.toFixed(5)}`;
    status.textContent = scope.status;
    text.textContent = scope.scope;
    value.textContent = formatMoney(scope.value);
    edit.textContent = "Edit";
    edit.addEventListener("click", () => selectScope(scope.id));

    wrap.appendChild(title);
    wrap.appendChild(location);
    head.appendChild(wrap);
    head.appendChild(status);
    meta.appendChild(value);
    meta.appendChild(edit);
    card.appendChild(head);
    card.appendChild(text);
    card.appendChild(meta);
    elements.list.appendChild(card);
  });

  if (!state.selectedId && state.scopes[0]) selectScope(state.scopes[0].id);
}

function selectScope(id) {
  const scope = state.scopes.find((item) => item.id === id);
  if (!scope) return;
  state.selectedId = id;
  elements.editId.value = scope.id;
  elements.company.value = scope.company;
  elements.address.value = scope.address;
  elements.scope.value = scope.scope;
  elements.status.value = scope.status;
  elements.value.value = scope.value;
  elements.lat.value = scope.lat.toFixed(5);
  elements.lng.value = scope.lng.toFixed(5);
  elements.editStatus.textContent = "Selected";
  renderAdmin();
}

async function saveEditedScope(event) {
  event.preventDefault();
  const updated = normalizeScope({
    id: elements.editId.value,
    company: elements.company.value,
    address: elements.address.value,
    scope: elements.scope.value,
    status: elements.status.value,
    value: elements.value.value,
    lat: elements.lat.value,
    lng: elements.lng.value,
  });

  if (!updated) {
    elements.editStatus.textContent = "Check required fields and Singapore coordinates.";
    return;
  }

  try {
    await updateScope(updated);
    state.scopes = await fetchScopes();
    state.selectedId = updated.id;
    elements.editStatus.textContent = "Saved";
    renderAdmin();
  } catch {
    elements.editStatus.textContent = "Save failed.";
  }
}

async function deleteSelectedScope() {
  const id = elements.editId.value;
  if (!id) return;

  const scope = state.scopes.find((item) => item.id === id);
  if (!scope || !confirm(`Delete ${scope.company}?`)) return;

  try {
    await deleteScope(id);
    state.scopes = await fetchScopes();
    state.selectedId = state.scopes[0]?.id || null;
    clearEditForm();
    elements.editStatus.textContent = state.scopes.length ? "Deleted" : "No scopes";
    renderAdmin();
  } catch {
    elements.editStatus.textContent = "Delete failed.";
  }
}

function clearEditForm() {
  elements.form.reset();
  elements.editId.value = "";
}

async function importCsv(event) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const importedScopes = parseCsvScopes(await file.text());
    if (!importedScopes.length) {
      elements.importStatus.textContent = "No valid Singapore scope rows found.";
      return;
    }

    state.scopes =
      elements.importMode.value === "replace" ? importedScopes : [...importedScopes, ...state.scopes];
    state.selectedId = importedScopes[0].id;
    await saveAllScopes(state.scopes);
    state.scopes = await fetchScopes();
    renderAdmin();
    elements.importStatus.textContent = `${importedScopes.length} CSV rows uploaded.`;
  } catch {
    elements.importStatus.textContent = "CSV import failed. Check the file columns.";
  } finally {
    event.target.value = "";
  }
}

function parseCsvScopes(text) {
  const rows = parseCsvRows(text).filter((row) => row.some((cell) => cell.trim()));
  if (rows.length < 2) return [];

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  return rows
    .slice(1)
    .map((row) => {
      const record = Object.fromEntries(headers.map((header, index) => [header, row[index] || ""]));
      return normalizeScope({
        company: pick(record, ["company", "company name", "contractor"]),
        address: pick(record, ["address", "company address", "site address", "location address"]),
        scope: pick(record, ["scope", "scope of work", "work scope", "description"]),
        status: pick(record, ["status", "stage"]),
        value: cleanNumber(pick(record, ["value", "contract value", "amount"])),
        lat: pick(record, ["lat", "latitude"]),
        lng: pick(record, ["lng", "lon", "long", "longitude"]),
      });
    })
    .filter(Boolean);
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  row.push(cell);
  rows.push(row);
  return rows;
}

function normalizeScope(scope) {
  const normalized = {
    id: scope.id || (crypto.randomUUID ? crypto.randomUUID() : `scope-${Date.now()}-${Math.random()}`),
    company: String(scope.company || "").trim(),
    address: String(scope.address || DEFAULT_ADDRESSES[String(scope.company || "").trim()] || "Address not provided").trim(),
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

function loadScopes() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveScopes() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.scopes));
}

async function fetchScopes() {
  try {
    const response = await fetch(API_SCOPES_URL);
    if (!response.ok) throw new Error("Scope API unavailable");
    const scopes = await response.json();
    return scopes.map(normalizeScope).filter(Boolean);
  } catch {
    return loadScopes().map(normalizeScope).filter(Boolean);
  }
}

async function saveAllScopes(scopes) {
  const response = await fetch(API_SCOPES_URL, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify(scopes.map(normalizeScope).filter(Boolean)),
  });
  if (!response.ok) throw new Error("Bulk save failed");
}

async function updateScope(scope) {
  const response = await fetch(`${API_SCOPES_URL}/${encodeURIComponent(scope.id)}`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify(scope),
  });
  if (!response.ok) throw new Error("Update failed");
}

async function deleteScope(id) {
  const response = await fetch(`${API_SCOPES_URL}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!response.ok) throw new Error("Delete failed");
}

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${getToken()}`,
  };
}

function getToken() {
  return sessionStorage.getItem(SESSION_KEY);
}

function pick(record, keys) {
  for (const key of keys) {
    if (record[key] !== undefined && String(record[key]).trim() !== "") return record[key];
  }
  return "";
}

function cleanNumber(value) {
  return String(value).replace(/[^0-9.-]/g, "");
}

function normalizeStatus(status) {
  const raw = String(status || "").trim().toLowerCase();
  const match = VALID_STATUSES.find((item) => item.toLowerCase() === raw);
  return match || "Planning";
}

function isSingaporeCoordinate(lat, lng) {
  return lat >= 1.1 && lat <= 1.5 && lng >= 103.5 && lng <= 104.1;
}

function statusToClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-SG", {
    style: "currency",
    currency: "SGD",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function downloadTemplate() {
  const csv = [
    "company,address,scope,status,value,lat,lng",
    '"Example Pte Ltd","10 Anson Road, Singapore 079903","Electrical inspection and handover report",Active,120000,1.30000,103.85000',
  ].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "singapore-scope-template.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

async function exportCsv() {
  try {
    const response = await fetch(API_EXPORT_URL, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    if (!response.ok) throw new Error("Export failed");
    const blob = await response.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "sankyu-scopes.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  } catch {
    elements.importStatus.textContent = "CSV export failed.";
  }
}
