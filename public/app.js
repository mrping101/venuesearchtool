// Venue search page. All values from the database or the web are set with textContent.
const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const c of children) if (c) n.append(c);
  return n;
}

function safeUrl(u) {
  if (!u) return null;
  const s = String(u).trim();
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    const url = new URL(withScheme);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href.replace(/^http:/, "https:") : null;
  } catch { return null; }
}

function link(u, label) {
  const href = safeUrl(u);
  return href ? el("a", { href, target: "_blank", rel: "noopener", text: label || u }) : document.createTextNode(String(u));
}

function details(rows) {
  const dl = el("dl");
  for (const [label, value] of rows) {
    if (value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length)) continue;
    const dd = el("dd");
    if (value instanceof Node) dd.append(value); else dd.textContent = Array.isArray(value) ? value.join(", ") : String(value);
    dl.append(el("dt", { text: label }), dd);
  }
  return dl;
}

function contact(v) {
  const span = el("span");
  const parts = [v.contact_name, v.email, v.phone].filter(Boolean);
  if (parts.length) span.append(parts.join(" · "));
  if (v.website) { if (parts.length) span.append(" · "); span.append(link(v.website, "website")); }
  return span.childNodes.length ? span : null;
}

function dbCard(v) {
  const tags = el("div", { class: "tags" });
  if (v.venue_visits.length) tags.append(el("span", { class: "tag visited", text: `Visited (${v.venue_visits.length})` }));
  for (const t of v.event_types || []) tags.append(el("span", { class: "tag", text: t }));
  const history = v.venue_event_history.filter((h) => h.event_name);
  const hist = history.length
    ? el("details", {}, el("summary", { text: `Past events (${history.length})` }),
        el("ul", {}, ...history.map((h) => el("li", { text: [h.event_name, h.year, h.participants ? `${h.participants} participants` : ""].filter(Boolean).join(" · ") }))))
    : null;
  const photos = v.photos.length ? el("div", { class: "photos" }, ...v.photos.map((p) => el("img", { src: p.url, alt: p.caption || v.name, loading: "lazy" }))) : null;
  const notes = v.notes ? el("details", {}, el("summary", { text: "Notes" }), el("p", { text: v.notes })) : null;
  const visits = [...v.venue_visits].sort((a, b) => String(b.visit_date).localeCompare(String(a.visit_date)));
  const visitBox = visits.length
    ? el("details", { open: "" }, el("summary", { text: `Visit notes (${visits.length})` }),
        ...visits.map((x) => el("div", { class: "visit-note" },
          el("div", { class: "status", text: [x.visit_date, x.visited_by, x.rating ? `rated ${x.rating}/5` : ""].filter(Boolean).join(" · ") }),
          x.notes ? el("p", { text: x.notes }) : null)))
    : null;
  const record = el("a", { href: `/visit.html?venue=${encodeURIComponent(v.id)}`, text: "Record a visit" });
  return el("article", { class: "card" },
    el("h3", { text: v.name }),
    el("div", { class: "where", text: [v.city, v.postcode].filter(Boolean).join(", ") }),
    tags,
    details([
      ["Venue type", v.venue_type], ["Owner", v.owner], ["Contact", contact(v)],
      ["Capacity", v.max_capacity ? `${v.max_capacity.toLocaleString()} participants (past events)` : ""],
      ["Terrain", v.terrain], ["Accessibility", v.accessibility], ["Parking / transport", v.parking],
      ["Nearest station", v.nearest_station], ["Hire cost", v.hire_cost],
    ]),
    visitBox, photos, hist, notes, el("div", { class: "actions" }, record));
}

function webCard(v, params) {
  const tags = el("div", { class: "tags" }, el("span", { class: "tag web", text: "From the web, unchecked" }));
  for (const t of v.past_events || []) tags.append(el("span", { class: "tag", text: t }));
  const nearby = (v.nearby_events || []).length
    ? el("ul", {}, ...v.nearby_events.map((e) => { const li = el("li", { text: `${e.date || "date?"}: ${e.name} ` }); if (e.url) li.append(link(e.url, "(source)")); return li; }))
    : (params.date ? el("span", { text: "None found" }) : null);
  const sources = (v.sources || []).length ? el("span", {}, ...v.sources.slice(0, 4).flatMap((s, i) => [i ? " · " : "", link(s, `source ${i + 1}`)])) : null;
  const save = el("button", { class: "secondary", type: "button", text: "Save to database" });
  save.addEventListener("click", async () => {
    save.disabled = true; save.textContent = "Saving…";
    const notes = [v.why_suitable, v.past_events?.length ? `Past events: ${v.past_events.join("; ")}` : "", v.capacity ? `Capacity: ${v.capacity}` : ""].filter(Boolean).join("\n");
    const res = await fetch("/api/venues", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      name: v.name, city: v.city, postcode: v.postcode, venue_type: v.venue_type, owner: v.owner, contact_name: v.contact_name,
      email: v.email, phone: v.phone, website: v.website, accessibility: v.accessibility, nearest_station: v.public_transport,
      parking: v.parking, hire_cost: v.hire_cost, terrain: v.terrain, notes, sources: v.sources || [],
      event_types: params.type ? [params.type] : [],
    }) });
    save.textContent = res.ok ? "Saved ✓" : "Could not save, try again";
    if (!res.ok) save.disabled = false;
  });
  return el("article", { class: "card" },
    el("h3", { text: v.name }),
    el("div", { class: "where", text: [v.city, v.postcode].filter(Boolean).join(", ") }),
    tags,
    v.why_suitable ? el("p", { text: v.why_suitable }) : null,
    details([
      ["Venue type", v.venue_type], ["Owner", v.owner], ["Contact", contact(v)], ["Capacity", v.capacity],
      ["Terrain", v.terrain], ["Accessibility", v.accessibility], ["Public transport", v.public_transport],
      ["Parking", v.parking], ["Hire cost", v.hire_cost], ["Events near your date", nearby], ["Sources", sources],
    ]),
    el("div", { class: "actions" }, save));
}

async function runWebSearch(params, known) {
  const status = $("web-status");
  const out = $("web-results");
  $("web-section").hidden = false;
  out.replaceChildren();
  status.textContent = "Researching the web, this usually takes 1 to 3 minutes…";
  try {
    const start = await fetch("/api/web-search", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...params, known }) });
    const { id, error } = await start.json();
    if (!id) throw new Error(error || "Could not start web search");
    const began = Date.now();
    while (Date.now() - began < 15 * 60 * 1000) {
      await new Promise((r) => setTimeout(r, 5000));
      const r = await (await fetch(`/api/web-search?id=${encodeURIComponent(id)}`)).json();
      if (r.status === "done") {
        const venues = r.results?.venues || [];
        status.textContent = `${venues.length} found`;
        out.replaceChildren(...venues.map((v) => webCard(v, params)));
        if (r.results?.summary) out.prepend(el("article", { class: "card" }, el("h3", { text: "Research summary" }), el("p", { text: r.results.summary })));
        const kv = r.results?.known_venue_events || [];
        if (kv.length) {
          const box = el("article", { class: "card" }, el("h3", { text: "Events near your date at venues in our database" }),
            el("ul", {}, ...kv.map((e) => { const li = el("li", { text: `${e.venue}: ${e.name} (${e.date || "date?"}) ` }); if (e.url) li.append(link(e.url, "source")); return li; })));
          out.insertBefore(box, out.children[1] || null);
        }
        return;
      }
      if (r.status === "error" || r.error) throw new Error(r.error || "Web search failed");
      status.textContent = `Researching the web… (${Math.round((Date.now() - began) / 1000)}s)`;
    }
    throw new Error("Web search took too long");
  } catch (e) {
    status.textContent = `Web search failed: ${e.message}`;
  }
}

$("search").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const f = new FormData(ev.target);
  const params = { area: f.get("area").trim(), type: f.get("type"), date: f.get("date") };
  const btn = ev.target.querySelector("button");
  btn.disabled = true;
  $("db-section").hidden = false;
  $("db-status").textContent = "Searching…";
  $("db-results").replaceChildren();
  let known = [];
  try {
    const q = new URLSearchParams({ area: params.area, type: params.type });
    const r = await (await fetch(`/api/search?${q}`)).json();
    if (r.error) throw new Error(r.error);
    $("db-status").textContent = `${r.count} found`;
    $("db-results").replaceChildren(...r.venues.slice(0, 50).map(dbCard));
    known = [...new Set(r.venues.map((v) => v.name))].slice(0, 15);
  } catch (e) {
    $("db-status").textContent = `Search failed: ${e.message}`;
  }
  btn.disabled = false;
  runWebSearch(params, known);
});
