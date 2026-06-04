const STORAGE_KEY = "sg-scope-map-items-v1";
const API_SCOPES_URL = "/api/scopes";
const SINGAPORE_CENTER = [1.3521, 103.8198];
const SINGAPORE_BOUNDS = [
  [1.205, 103.605],
  [1.475, 104.075],
];
const SINGAPORE_MAX_BOUNDS = [
  [1.18, 103.56],
  [1.49, 104.1],
];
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

const freshSampleScopes = () => sampleScopes.map((scope) => ({ ...scope }));

const state = {
  scopes: [],
  filter: "All",
  search: "",
  selectedId: null,
  map: null,
  markerLayer: null,
};

const elements = {
  list: document.querySelector("#scopeList"),
  totalProjects: document.querySelector("#totalProjects"),
  activeProjects: document.querySelector("#activeProjects"),
  search: document.querySelector("#searchInput"),
  tabs: document.querySelectorAll(".tab"),
};

init();

async function init() {
  state.scopes = await fetchScopes();
  if (!state.scopes.length) {
    state.scopes = freshSampleScopes();
  }

  initMap();
  bindEvents();
  render();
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

function initMap() {
  if (!window.L) {
    document.querySelector(".map-fallback strong").textContent = "Map library unavailable";
    return;
  }

  state.map = L.map("map", {
    zoomControl: true,
    preferCanvas: true,
    maxBounds: SINGAPORE_MAX_BOUNDS,
    maxBoundsViscosity: 1,
    minZoom: 12,
    maxZoom: 19,
    worldCopyJump: false,
  });

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(state.map);

  state.markerLayer = L.layerGroup().addTo(state.map);
  alignMap();
  setTimeout(alignMap, 250);
  window.addEventListener("resize", alignMap);

  state.map.on("click", () => state.map.closePopup());
}

function alignMap() {
  if (!state.map) return;
  state.map.invalidateSize(false);
  state.map.setMaxBounds(SINGAPORE_MAX_BOUNDS);
  state.map.fitBounds(SINGAPORE_BOUNDS, {
    animate: false,
    padding: [12, 12],
  });
  if (state.map.getZoom() < 12) state.map.setZoom(12, { animate: false });
  document.querySelector("#map").classList.add("is-ready");
}

function bindEvents() {
  elements.search.addEventListener("input", (event) => {
    state.search = event.target.value.trim().toLowerCase();
    render();
  });

  elements.tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      state.filter = tab.dataset.filter;
      elements.tabs.forEach((item) => item.classList.toggle("is-active", item === tab));
      render();
    });
  });
}

function render() {
  renderStats();
  renderList();
  renderMarkers();
}

function renderStats() {
  const total = state.scopes.length;
  const active = state.scopes.filter((item) => item.status === "Active").length;
  elements.totalProjects.textContent = total;
  elements.activeProjects.textContent = active;
}

function renderList() {
  elements.list.textContent = "";
  const scopes = filteredScopes();

  if (!scopes.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No scopes match the current filter.";
    elements.list.appendChild(empty);
    return;
  }

  scopes.forEach((scope) => {
    const statusClass = statusToClass(scope.status);
    const card = document.createElement("article");
    const cardHead = document.createElement("div");
    const titleWrap = document.createElement("div");
    const title = document.createElement("h3");
    const location = document.createElement("p");
    const status = document.createElement("span");
    const scopeText = document.createElement("p");
    const meta = document.createElement("div");
    const value = document.createElement("span");
    const locate = document.createElement("button");

    card.className = "scope-card";
    card.dataset.id = scope.id;
    card.classList.toggle("is-selected", scope.id === state.selectedId);
    cardHead.className = "card-head";
    location.className = "scope-location";
    status.className = `status-pill ${statusClass}`;
    scopeText.className = "scope-text";
    meta.className = "card-meta";
    value.className = "scope-value";
    locate.className = "locate-button";
    locate.type = "button";

    title.textContent = scope.company;
    location.textContent = `${scope.lat.toFixed(5)}, ${scope.lng.toFixed(5)}`;
    status.textContent = scope.status;
    scopeText.textContent = scope.scope;
    value.textContent = formatMoney(scope.value);
    locate.textContent = "Locate";

    locate.addEventListener("click", () => focusScope(scope));

    titleWrap.appendChild(title);
    titleWrap.appendChild(location);
    cardHead.appendChild(titleWrap);
    cardHead.appendChild(status);
    meta.appendChild(value);
    meta.appendChild(locate);
    card.appendChild(cardHead);
    card.appendChild(scopeText);
    card.appendChild(meta);
    elements.list.appendChild(card);
  });
}

function renderMarkers() {
  if (!state.markerLayer) return;
  state.markerLayer.clearLayers();

  filteredScopes().forEach((scope) => {
    const marker = L.marker([scope.lat, scope.lng], {
      icon: L.divIcon({
        className: "",
        html: `<span class="work-marker ${statusToClass(scope.status)}">${scope.company.charAt(0).toUpperCase()}</span>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }),
    });

    marker.bindPopup(createScopePopup(scope), {
      className: "scope-popup-shell",
      maxWidth: 320,
      minWidth: 260,
    });
    marker.on("click", () => {
      state.selectedId = scope.id;
      renderList();
    });
    marker.addTo(state.markerLayer);
  });

  requestAnimationFrame(() => state.map.invalidateSize(false));
}

function createScopePopup(scope) {
  return `
    <article class="scope-popup">
      <header class="scope-popup__header">
        <h3>${escapeHtml(scope.company)}</h3>
        <span class="status-pill ${statusToClass(scope.status)}">${escapeHtml(scope.status)}</span>
      </header>
      <dl class="scope-popup__details">
        <div>
          <dt>Job scope</dt>
          <dd>${escapeHtml(scope.scope)}</dd>
        </div>
        <div>
          <dt>Company address</dt>
          <dd>${escapeHtml(scope.address)}</dd>
        </div>
        <div>
          <dt>Map location</dt>
          <dd>${scope.lat.toFixed(5)}, ${scope.lng.toFixed(5)}</dd>
        </div>
      </dl>
    </article>
  `;
}

function filteredScopes() {
  return state.scopes.filter((scope) => {
    const statusMatch = state.filter === "All" || scope.status === state.filter;
    const haystack = `${scope.company} ${scope.address} ${scope.scope} ${scope.status}`.toLowerCase();
    return statusMatch && haystack.includes(state.search);
  });
}

function focusScope(scope) {
  state.selectedId = scope.id;
  if (state.map) {
    state.map.setView([scope.lat, scope.lng], 14);
    state.markerLayer.eachLayer((marker) => {
      const markerLatLng = marker.getLatLng();
      if (markerLatLng.lat === scope.lat && markerLatLng.lng === scope.lng) {
        marker.openPopup();
      }
    });
  }
  renderList();
}

function deleteScope(id) {
  state.scopes = state.scopes.filter((scope) => scope.id !== id);
  if (state.selectedId === id) state.selectedId = null;
  saveScopes();
  render();
}

function resetFilters() {
  state.filter = "All";
  state.search = "";
  elements.search.value = "";
  elements.tabs.forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.filter === "All");
  });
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

async function importCsv(event) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const text = await file.text();
    const importedScopes = parseCsvScopes(text);

    if (!importedScopes.length) {
      elements.importStatus.textContent = "No valid Singapore scope rows found.";
      return;
    }

    if (elements.importMode.value === "replace") {
      state.scopes = importedScopes;
    } else {
      state.scopes = [...importedScopes, ...state.scopes];
    }

    state.selectedId = importedScopes[0].id;
    resetFilters();
    saveScopes();
    render();
    focusScope(importedScopes[0]);
    elements.importStatus.textContent = `${importedScopes.length} CSV rows plotted.`;
  } catch (error) {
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

function statusToClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function isSingaporeCoordinate(lat, lng) {
  return lat >= 1.1 && lat <= 1.5 && lng >= 103.5 && lng <= 104.1;
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-SG", {
    style: "currency",
    currency: "SGD",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return entities[char];
  });
}
