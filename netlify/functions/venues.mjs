// POST /api/venues  - save a venue found on the web into the database (marked unchecked).
import { db, json } from "./_db.mjs";

const ALLOWED = ["name", "city", "postcode", "venue_type", "owner", "contact_name", "email", "phone", "website",
  "event_types", "max_capacity", "terrain", "accessibility", "parking", "nearest_station", "hire_cost", "notes", "sources"];

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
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
