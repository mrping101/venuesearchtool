// GET  /api/venues?id=...  - one venue (for the visit form)
// GET  /api/venues?q=...   - quick name lookup (for picking a venue)
// POST /api/venues         - save a venue found on the web (marked unchecked)
import { store, json } from "./_store.mjs";

const ALLOWED = ["name", "city", "postcode", "venue_type", "owner", "contact_name", "email", "phone", "website",
  "event_types", "max_capacity", "terrain", "accessibility", "parking", "nearest_station", "hire_cost", "notes", "sources"];

export default async (req) => {
  try {
    if (req.method === "GET") {
      const p = new URL(req.url).searchParams;
      if (p.get("id")) return json(await store.getVenue(p.get("id")));
      const q = (p.get("q") || "").trim().toLowerCase();
      if (q.length < 2) return json([]);
      const all = await store.allVenues();
      return json(all
        .filter((v) => [v.name, v.city].some((s) => s && s.toLowerCase().includes(q)) || (v.postcode || "").toLowerCase().startsWith(q))
        .slice(0, 20)
        .map(({ id, name, city, postcode }) => ({ id, name, city, postcode })));
    }
    if (req.method !== "POST") return json({ error: "GET or POST only" }, 405);
    const body = await req.json();
    const row = { data_status: "from web, unchecked", updated_by: "web search" };
    for (const k of ALLOWED) if (body[k] !== undefined && body[k] !== "") row[k] = body[k];
    if (!row.name) return json({ error: "name is required" }, 400);
    if (row.max_capacity) row.max_capacity = parseInt(row.max_capacity, 10) || null;
    return json({ id: await store.createVenue(row) });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/venues" };
