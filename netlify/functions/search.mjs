// GET /api/search?area=Leeds&type=5k
// Searches the venue database. The database is small (hundreds of venues), so we
// filter by area in SQL and by event type in code, then rank.
import { db, json } from "./_db.mjs";

const TYPE_WORDS = {
  "5k": ["5k", "5 k", "5km"],
  "10k": ["10k", "10 k", "10km"],
  walk: ["walk"],
  trek: ["trek", "trail", "hike"],
  run: ["run", "race", "5k", "10k", "marathon", "muddy"],
  obstacle: ["muddy", "obstacle"],
};

export default async (req) => {
  const p = new URL(req.url).searchParams;
  const area = (p.get("area") || "").trim();
  const type = (p.get("type") || "").trim().toLowerCase();
  try {
    const supabase = db();
    let q = supabase
      .from("venues")
      .select("*, venue_event_history(event_name, year, participants), venue_visits(id, visit_date, visited_by, rating, notes), venue_photos(storage_path, caption)")
      .order("name");
    if (area) {
      const a = area.replace(/[%,()]/g, " ").trim();
      q = q.or(`city.ilike.%${a}%,postcode.ilike.${a}%,name.ilike.%${a}%,region.ilike.%${a}%,notes.ilike.%${a}%`);
    }
    const { data, error } = await q.limit(500);
    if (error) throw error;
    const words = TYPE_WORDS[type] || (type ? [type] : []);
    const hits = data.filter((v) => {
      if (!words.length) return true;
      const text = [...(v.event_types || []), ...v.venue_event_history.map((h) => h.event_name || "")].join(" ").toLowerCase();
      return words.some((w) => text.includes(w));
    });
    // Rank: visited venues first, then more complete records, then bigger capacity.
    const score = (v) =>
      (v.venue_visits.length ? 100 : 0) +
      ["email", "phone", "website", "postcode", "accessibility", "hire_cost", "terrain"].filter((f) => v[f]).length * 5 +
      Math.min((v.max_capacity || 0) / 1000, 10);
    hits.sort((a, b) => score(b) - score(a));
    for (const v of hits) {
      v.photos = v.venue_photos.map((ph) => ({
        url: supabase.storage.from("venue-photos").getPublicUrl(ph.storage_path).data.publicUrl,
        caption: ph.caption,
      }));
      delete v.venue_photos;
    }
    return json({ count: hits.length, venues: hits });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/search" };
