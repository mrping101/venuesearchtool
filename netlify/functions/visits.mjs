// POST /api/visits - record a venue visit: optional new venue, detail updates, notes and photos.
import { db, json } from "./_db.mjs";

const UPDATABLE = ["name", "city", "postcode", "what3words", "venue_type", "owner", "contact_name", "contact_role",
  "email", "phone", "website", "booking_process", "route_options", "terrain", "gradient", "event_village_space",
  "facilities", "restrictions", "accessibility", "accessible_toilets", "nearest_station", "bus_routes", "parking",
  "hire_cost", "hire_cost_includes", "max_capacity"];
const TYPES = ["5k", "10k", "walk", "trek", "obstacle", "festival"];

const clip = (v, n = 2000) => (v === undefined || v === null ? null : String(v).slice(0, n));

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const b = await req.json();
    const by = clip(b.visited_by, 100);
    if (!by) return json({ error: "Please add who visited" }, 400);
    const supabase = db();

    // Detail changes from the visit
    const updates = {};
    for (const k of UPDATABLE) {
      if (b.updates && b.updates[k] !== undefined && String(b.updates[k]).trim() !== "") updates[k] = clip(b.updates[k]).trim();
    }
    if (updates.max_capacity) updates.max_capacity = parseInt(updates.max_capacity, 10) || null;
    const suitable = (b.suitable_for || []).filter((t) => TYPES.includes(t));

    let venueId = b.venue_id;
    if (!venueId) {
      if (!updates.name) return json({ error: "Pick a venue or enter a new venue name" }, 400);
      const { data, error } = await supabase.from("venues")
        .insert({ ...updates, event_types: suitable, data_status: "verified", updated_by: by })
        .select("id").single();
      if (error) throw error;
      venueId = data.id;
    } else {
      const { data: cur, error } = await supabase.from("venues").select("event_types").eq("id", venueId).single();
      if (error) throw error;
      const eventTypes = [...new Set([...(cur.event_types || []), ...suitable])];
      const { error: uerr } = await supabase.from("venues")
        .update({ ...updates, event_types: eventTypes, data_status: "verified", updated_by: by, updated_at: new Date().toISOString() })
        .eq("id", venueId);
      if (uerr) throw uerr;
    }

    const rating = parseInt(b.rating, 10);
    const { data: visit, error: verr } = await supabase.from("venue_visits").insert({
      venue_id: venueId,
      visit_date: b.visit_date || new Date().toISOString().slice(0, 10),
      visited_by: by,
      notes: clip(b.notes, 10000),
      rating: rating >= 1 && rating <= 5 ? rating : null,
      suitable_for: suitable,
      confirmed_fields: Object.keys(updates),
    }).select("id").single();
    if (verr) throw verr;

    const photos = (b.photos || []).filter((p) => p && typeof p.path === "string" && p.path.startsWith("visits/")).slice(0, 30);
    if (photos.length) {
      const { error: perr } = await supabase.from("venue_photos").insert(
        photos.map((p) => ({ venue_id: venueId, visit_id: visit.id, storage_path: p.path, caption: clip(p.caption, 300) })));
      if (perr) throw perr;
    }
    return json({ venue_id: venueId, visit_id: visit.id });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/visits" };
