// Supabase implementation of the venue store.
import { createClient } from "@supabase/supabase-js";

let client;
function db() {
  if (client) return client;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY must be set in Netlify");
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}
const must = ({ data, error }) => { if (error) throw error; return data; };

export async function allVenues() {
  const rows = must(await db().from("venues")
    .select("*, venue_event_history(event_name, year, participants), venue_visits(id, visit_date, visited_by, rating, notes), venue_photos(storage_path, caption)")
    .order("name").limit(5000));
  for (const v of rows) {
    v.photos = v.venue_photos.map((p) => ({ url: `/api/photo?path=${encodeURIComponent(p.storage_path)}`, caption: p.caption }));
    delete v.venue_photos;
  }
  return rows;
}
export async function getVenue(id) { return must(await db().from("venues").select("*").eq("id", id).single()); }
export async function createVenue(row) { return must(await db().from("venues").insert(row).select("id").single()).id; }
export async function updateVenue(id, patch) { must(await db().from("venues").update(patch).eq("id", id)); }
export async function addHistory(rows) { if (rows.length) must(await db().from("venue_event_history").insert(rows)); }
export async function createVisit(row) { return must(await db().from("venue_visits").insert(row).select("id").single()).id; }
export async function addPhotos(rows) { if (rows.length) must(await db().from("venue_photos").insert(rows)); }

export async function uploadPhoto(path, bytes, type) {
  must(await db().storage.from("venue-photos").upload(path, bytes, { contentType: type }));
}
export async function photoUrl(path) {
  return db().storage.from("venue-photos").getPublicUrl(path).data.publicUrl;
}

export async function createWebSearch(params) { return must(await db().from("web_searches").insert({ params }).select("id").single()).id; }
export async function getWebSearch(id) { return must(await db().from("web_searches").select("params, status, results, error").eq("id", id).single()); }
export async function updateWebSearch(id, patch) { must(await db().from("web_searches").update(patch).eq("id", id)); }

// Used by the SharePoint migration to read everything.
export async function exportAll() {
  const venues = must(await db().from("venues").select("*").limit(5000));
  const history = must(await db().from("venue_event_history").select("*").limit(20000));
  const visits = must(await db().from("venue_visits").select("*").limit(20000));
  const photos = must(await db().from("venue_photos").select("*").limit(20000));
  return { venues, history, visits, photos };
}
export async function downloadPhoto(path) {
  const { data, error } = await db().storage.from("venue-photos").download(path);
  if (error) throw error;
  return { bytes: new Uint8Array(await data.arrayBuffer()), type: data.type || "image/jpeg" };
}
