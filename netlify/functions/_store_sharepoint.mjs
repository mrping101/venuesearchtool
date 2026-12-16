// SharePoint (Microsoft Graph) implementation of the venue store.
// Lists: Venues, Venue Event History, Venue Visits, Venue Photo Records, Web Searches.
// Photos are files in the "Venue Photos" document library.
// Env: MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET, SHAREPOINT_SITE_URL.

const G = "https://graph.microsoft.com/v1.0";
export const LISTS = {
  venues: "Venues",
  history: "Venue Event History",
  visits: "Venue Visits",
  photos: "Venue Photo Records",
  searches: "Web Searches",
};
export const LIBRARY = "Venue Photos";

// Columns per list: [field name, kind]. kind: text | note | number | date | json.
// The list's built-in Title column holds the venue name / event name / visitor etc.
export const COLUMNS = {
  venues: [
    ["alsoKnownAs", "array"], ["city", "text"], ["region", "text"], ["postcode", "text"], ["what3words", "text"],
    ["latitude", "number"], ["longitude", "number"], ["venueType", "text"], ["venueOwner", "text"],
    ["contactName", "text"], ["contactRole", "text"], ["email", "text"], ["phone", "text"], ["website", "text"],
    ["bookingProcess", "note"], ["eventTypes", "array"], ["maxCapacity", "number"], ["routeOptions", "note"],
    ["terrain", "note"], ["gradient", "text"], ["eventVillageSpace", "note"], ["facilities", "note"],
    ["restrictions", "note"], ["accessibility", "note"], ["accessibleToilets", "text"], ["nearestStation", "note"],
    ["busRoutes", "note"], ["parking", "note"], ["hireCost", "note"], ["hireCostYear", "number"],
    ["hireCostIncludes", "note"], ["notes", "note"], ["sources", "array"], ["dataStatus", "text"], ["updatedBy", "text"],
  ],
  history: [["venueId", "number"], ["year", "number"], ["client", "text"], ["participants", "number"], ["details", "note"], ["sourceFile", "note"]],
  visits: [["venueId", "number"], ["visitDate", "date"], ["rating", "number"], ["notes", "note"], ["suitableFor", "array"], ["confirmedFields", "array"]],
  photos: [["venueId", "number"], ["visitId", "number"], ["storagePath", "text"], ["fileId", "text"], ["caption", "note"]],
  searches: [["params", "json"], ["status", "text"], ["results", "json"], ["error", "note"]],
};
// Which app field sits in each list's Title column.
const TITLE = { venues: "name", history: "event_name", visits: "visited_by", photos: "caption_title", searches: "label" };

const snake = (s) => s.replace(/[A-Z]/g, (c) => "_" + c.toLowerCase());
const camel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const NAME_MAP = { venue_owner: "owner" }; // SharePoint name -> app name where they differ
const APP_TO_SP = { owner: "venueOwner" };

// ---- auth and plumbing ----
let token = null;
async function getToken() {
  if (token && token.exp > Date.now() + 60000) return token.value;
  const { MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET } = process.env;
  if (!MS_TENANT_ID || !MS_CLIENT_ID || !MS_CLIENT_SECRET) throw new Error("MS_TENANT_ID, MS_CLIENT_ID and MS_CLIENT_SECRET must be set in Netlify");
  const r = await fetch(`https://login.microsoftonline.com/${MS_TENANT_ID}/oauth2/v2.0/token`, {
    method: "POST",
    body: new URLSearchParams({ client_id: MS_CLIENT_ID, client_secret: MS_CLIENT_SECRET, scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials" }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Microsoft sign-in failed: ${j.error_description || j.error}`);
  token = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return token.value;
}

export async function graph(path, opts = {}, attempt = 0) {
  const url = path.startsWith("http") ? path : G + path;
  const headers = { authorization: `Bearer ${await getToken()}`, ...(opts.headers || {}) };
  let body = opts.body;
  if (body && !(body instanceof Uint8Array) && typeof body !== "string") { body = JSON.stringify(body); headers["content-type"] = "application/json"; }
  const r = await fetch(url, { method: opts.method || "GET", headers, body, redirect: opts.redirect || "follow" });
  if ((r.status === 429 || r.status === 503) && attempt < 5) {
    const wait = (parseInt(r.headers.get("retry-after") || "2", 10) || 2) * 1000;
    await new Promise((res) => setTimeout(res, wait));
    return graph(path, opts, attempt + 1);
  }
  if (opts.raw) return r;
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`SharePoint error ${r.status}: ${j.error?.message || r.statusText}`);
  return j;
}

let siteId;
export async function site() {
  if (siteId) return siteId;
  const u = new URL(process.env.SHAREPOINT_SITE_URL || "");
  if (!u.hostname) throw new Error("SHAREPOINT_SITE_URL must be set in Netlify");
  const path = u.pathname.replace(/\/$/, "");
  siteId = (await graph(`/sites/${u.hostname}:${path || "/"}`)).id;
  return siteId;
}

const listIds = {};
export async function listId(key, { optional = false } = {}) {
  if (listIds[key]) return listIds[key];
  const name = key === "library" ? LIBRARY : LISTS[key];
  const r = await graph(`/sites/${await site()}/lists?$select=id,displayName&$top=200`);
  for (const l of r.value) {
    for (const [k, n] of Object.entries(LISTS)) if (l.displayName === n) listIds[k] = l.id;
    if (l.displayName === LIBRARY) listIds.library = l.id;
  }
  if (!listIds[key] && !optional) throw new Error(`SharePoint list "${name}" not found. Run the setup first.`);
  return listIds[key];
}

let driveId;
async function drive() {
  if (driveId) return driveId;
  driveId = (await graph(`/sites/${await site()}/lists/${await listId("library")}/drive?$select=id`)).id;
  return driveId;
}

// ---- field conversion ----
function toSp(key, row) {
  const cols = Object.fromEntries(COLUMNS[key]);
  const f = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined) continue;
    if (k === TITLE[key]) { f.Title = v === null ? "" : String(v).slice(0, 255); continue; }
    const name = APP_TO_SP[k] || camel(k);
    const kind = cols[name];
    if (!kind) continue;
    if (v === null || v === "") { f[name] = null; continue; }
    if (kind === "array") f[name] = (Array.isArray(v) ? v : [v]).join("\n");
    else if (kind === "json") f[name] = JSON.stringify(v);
    else if (kind === "number") f[name] = Number(v);
    else if (kind === "date") f[name] = new Date(v).toISOString();
    else f[name] = kind === "text" ? String(v).slice(0, 255) : String(v);
  }
  return f;
}

function fromSp(key, item) {
  const f = item.fields || {};
  const row = { id: Number(item.id), created_at: item.createdDateTime, updated_at: item.lastModifiedDateTime };
  row[TITLE[key]] = f.Title ?? null;
  for (const [name, kind] of COLUMNS[key]) {
    const app = NAME_MAP[snake(name)] || snake(name);
    let v = f[name];
    if (v === undefined || v === null || v === "") v = kind === "array" ? [] : null;
    else if (kind === "array") v = String(v).split("\n").map((s) => s.trim()).filter(Boolean);
    else if (kind === "json") { try { v = JSON.parse(v); } catch { v = null; } }
    else if (kind === "date") v = String(v).slice(0, 10);
    row[app] = v;
  }
  return row;
}

async function listAll(key) {
  const out = [];
  let next = `/sites/${await site()}/lists/${await listId(key)}/items?$expand=fields&$top=999`;
  while (next) {
    const r = await graph(next);
    out.push(...r.value.map((i) => fromSp(key, i)));
    next = r["@odata.nextLink"];
  }
  return out;
}

async function create(key, row) {
  const r = await graph(`/sites/${await site()}/lists/${await listId(key)}/items`, { method: "POST", body: { fields: toSp(key, row) } });
  return Number(r.id);
}
async function update(key, id, patch) {
  await graph(`/sites/${await site()}/lists/${await listId(key)}/items/${id}/fields`, { method: "PATCH", body: toSp(key, patch) });
}
async function getOne(key, id) {
  return fromSp(key, await graph(`/sites/${await site()}/lists/${await listId(key)}/items/${id}?$expand=fields`));
}

// Create many items with Graph $batch (20 per call). Returns new ids in order.
export async function createMany(key, rows) {
  const ids = [];
  const base = `/sites/${await site()}/lists/${await listId(key)}/items`;
  for (let i = 0; i < rows.length; i += 20) {
    const chunk = rows.slice(i, i + 20);
    let pending = chunk.map((row, j) => ({ id: String(j), method: "POST", url: base, headers: { "content-type": "application/json" }, body: { fields: toSp(key, row) } }));
    const got = {};
    for (let attempt = 0; pending.length && attempt < 6; attempt++) {
      const r = await graph("/$batch", { method: "POST", body: { requests: pending } });
      const retry = [];
      let wait = 0;
      for (const resp of r.responses) {
        if (resp.status === 201) got[resp.id] = Number(resp.body.id);
        else if (resp.status === 429 || resp.status === 503) { retry.push(pending.find((p) => p.id === resp.id)); wait = Math.max(wait, parseInt(resp.headers?.["Retry-After"] || "3", 10)); }
        else throw new Error(`SharePoint batch error ${resp.status}: ${resp.body?.error?.message}`);
      }
      pending = retry;
      if (pending.length) await new Promise((res) => setTimeout(res, wait * 1000));
    }
    if (pending.length) throw new Error("SharePoint kept throttling the import; try again in a few minutes");
    chunk.forEach((_, j) => ids.push(got[String(j)]));
  }
  return ids;
}

// ---- store interface (same as _store_supabase.mjs) ----
export async function allVenues() {
  const [venues, history, visits, photos] = await Promise.all([listAll("venues"), listAll("history"), listAll("visits"), listAll("photos")]);
  const by = (rows) => rows.reduce((m, r) => ((m[r.venue_id] ||= []).push(r), m), {});
  const h = by(history), vi = by(visits), ph = by(photos);
  for (const v of venues) {
    v.venue_event_history = (h[v.id] || []).map((r) => ({ event_name: r.event_name, year: r.year, participants: r.participants }));
    v.venue_visits = (vi[v.id] || []).map((r) => ({ id: r.id, visit_date: r.visit_date, visited_by: r.visited_by, rating: r.rating, notes: r.notes }));
    v.photos = (ph[v.id] || []).map((r) => ({ url: `/api/photo?path=${encodeURIComponent(r.storage_path)}`, caption: r.caption }));
  }
  return venues.sort((a, b) => String(a.name).localeCompare(String(b.name)));
}
export const getVenue = (id) => getOne("venues", id);
export const createVenue = (row) => create("venues", row);
export const updateVenue = (id, patch) => update("venues", id, patch);
export async function addHistory(rows) { if (rows.length) await createMany("history", rows); }
export const createVisit = (row) => create("visits", row);
export async function addPhotos(rows) {
  if (rows.length) await createMany("photos", rows.map((r) => ({ ...r, caption_title: (r.caption || "").slice(0, 255) })));
}

export async function uploadPhoto(path, bytes, type) {
  await graph(`/drives/${await drive()}/root:/${path}:/content`, { method: "PUT", body: bytes, headers: { "content-type": type } });
}
export async function photoUrl(path) {
  const item = await graph(`/drives/${await drive()}/root:/${path}?$select=id,@microsoft.graph.downloadUrl`);
  return item["@microsoft.graph.downloadUrl"];
}

export const createWebSearch = (params) => create("searches", { label: `${params.type || "any"} near ${params.area}`, params, status: "pending" });
export const getWebSearch = (id) => getOne("searches", id);
export const updateWebSearch = (id, patch) => update("searches", id, patch);

// ---- setup: create the lists and photo library if they don't exist ----
function columnDef([name, kind]) {
  if (kind === "number") return { name, number: {} };
  if (kind === "date") return { name, dateTime: { format: "dateOnly" } };
  if (kind === "text") return { name, text: {} };
  return { name, text: { allowMultipleLines: true, linesForEditing: 6, textType: "plain" } };
}
export async function setup() {
  const s = await site();
  const done = [];
  for (const key of Object.keys(LISTS)) {
    if (await listId(key, { optional: true })) { done.push(`${LISTS[key]}: already there`); continue; }
    const r = await graph(`/sites/${s}/lists`, { method: "POST", body: { displayName: LISTS[key], columns: COLUMNS[key].map(columnDef), list: { template: "genericList" } } });
    listIds[key] = r.id;
    done.push(`${LISTS[key]}: created`);
  }
  if (await listId("library", { optional: true })) done.push(`${LIBRARY}: already there`);
  else {
    const r = await graph(`/sites/${s}/lists`, { method: "POST", body: { displayName: LIBRARY, list: { template: "documentLibrary" } } });
    listIds.library = r.id;
    done.push(`${LIBRARY}: created`);
  }
  return done;
}
export async function counts() {
  const out = {};
  for (const key of Object.keys(LISTS)) out[LISTS[key]] = (await listId(key, { optional: true })) ? (await listAll(key)).length : "missing";
  return out;
}
