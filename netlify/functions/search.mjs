// GET /api/search?area=Leeds&type=5k
// The database is small (hundreds of venues), so we load it and filter in code.
import { store, json } from "./_store.mjs";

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
  const area = (p.get("area") || "").trim().toLowerCase();
  const type = (p.get("type") || "").trim().toLowerCase();
  try {
    const all = await store.allVenues();
    const words = TYPE_WORDS[type] || (type ? [type] : []);
    const hits = all.filter((v) => {
      if (area) {
        const inArea = [v.city, v.name, v.region, v.notes].some((s) => s && s.toLowerCase().includes(area)) ||
          (v.postcode && v.postcode.toLowerCase().startsWith(area));
        if (!inArea) return false;
      }
      if (!words.length) return true;
      const text = [...(v.event_types || []), ...v.venue_event_history.map((h) => h.event_name || ""), ...(v.venue_visits || []).map(() => "")].join(" ").toLowerCase();
      return words.some((w) => text.includes(w));
    });
    // Rank: visited venues first, then more complete records, then bigger capacity.
    const score = (v) =>
      (v.venue_visits.length ? 100 : 0) +
      ["email", "phone", "website", "postcode", "accessibility", "hire_cost", "terrain"].filter((f) => v[f]).length * 5 +
      Math.min((v.max_capacity || 0) / 1000, 10);
    hits.sort((a, b) => score(b) - score(a));
    return json({ count: hits.length, venues: hits });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/search" };
