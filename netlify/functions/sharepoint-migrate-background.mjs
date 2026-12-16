// Background function: copies all venue data and photos from Supabase into SharePoint.
// Refuses to run if the SharePoint Venues list already has items, so it can't duplicate.
import { supabase, sharepoint } from "./_store.mjs";

export default async () => {
  try {
    const counts = await sharepoint.counts();
    if (counts[sharepoint.LISTS.venues] !== 0) { console.log("Venues list not empty, skipping migration", counts); return; }
    const { venues, history, visits, photos } = await supabase.exportAll();
    const strip = ({ id, created_at, updated_at, ...rest }) => rest;
    const newIds = await sharepoint.createMany("venues", venues.map(strip));
    const map = Object.fromEntries(venues.map((v, i) => [v.id, newIds[i]]));
    console.log(`venues: ${newIds.length}`);
    await sharepoint.createMany("history", history.map(({ id, venue_id, ...h }) => ({ ...h, venue_id: map[venue_id] })));
    console.log(`history: ${history.length}`);
    const visitIds = await sharepoint.createMany("visits", visits.map(({ id, venue_id, created_at, ...v }) => ({ ...v, venue_id: map[venue_id] })));
    const vmap = Object.fromEntries(visits.map((v, i) => [v.id, visitIds[i]]));
    console.log(`visits: ${visits.length}`);
    for (const p of photos) {
      const { bytes, type } = await supabase.downloadPhoto(p.storage_path);
      await sharepoint.uploadPhoto(p.storage_path, bytes, type);
    }
    await sharepoint.addPhotos(photos.map((p) => ({ venue_id: map[p.venue_id], visit_id: p.visit_id ? vmap[p.visit_id] : null, storage_path: p.storage_path, caption: p.caption })));
    console.log(`photos: ${photos.length}. Migration complete.`);
  } catch (e) {
    console.error("Migration failed:", e);
  }
};
