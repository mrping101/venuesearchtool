// GET  /api/venues?id=...  - one venue (for the visit form)
// GET  /api/venues?q=...   - quick name lookup (for picking a venue)
// POST /api/venues         - save a venue found on the web into the database (marked unchecked)
import { db, json } from "./_db.mjs";

const ALLOWED = ["name", "city", "postcode", "venue_type", "owner", "contact_name", "email", "phone", "website",
  "event_types", "max_capacity", "terrain", "accessibility", "parking", "nearest_station", "hire_cost", "notes", "sources"];

export default async (req) => {
  try {
    if (req.method === "GET") {
      const p = new URL(req.url).searchParams;
      if (p.get("id")) {
        const { data, error } = await db().from("venues").select("*").eq("id", p.get("id")).single();
        if (error) throw error;
        return json(data);
      }
      const q = (p.get("q") || "").replace(/[%,()]/g, " ").trim();
      if (q.length < 2) return json([]);
      const { data, error } = await db().from("venues").select("id, name, city, postcode")
        .or(`name.ilike.%${q}%,city.ilike.%${q}%,postcode.ilike.${q}%`).order("name").limit(20);
      if (error) throw error;
      return json(data);
    }
    if (req.method !== "POST") return json({ error: "GET or POST only" }, 405);
    const body = await req.json();
    const row = { data_status: "from web, unchecked", updated_by: "web search" };
    for (const k of ALLOWED) if (body[k] !== undefined && body[k] !== "") row[k] = body[k];
    if (!row.name) return json({ error: "name is required" }, 400);
    if (row.max_capacity) row.max_capacity = parseInt(row.max_capacity, 10) || null;
    const { data, error } = await db().from("venues").insert(row).select("id").single();
    if (error) throw error;
    return json({ id: data.id });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/venues" };
