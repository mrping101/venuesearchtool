// GET  /api/sharepoint            - check the SharePoint connection and list counts
// POST /api/sharepoint {action:"setup"}   - create the lists and photo library (safe to repeat)
// POST /api/sharepoint {action:"migrate"} - start copying everything from Supabase (only into empty lists)
import { sharepoint, json } from "./_store.mjs";

export default async (req) => {
  try {
    if (req.method === "GET") return json({ ok: true, counts: await sharepoint.counts() });
    const { action } = await req.json();
    if (action === "setup") return json({ ok: true, done: await sharepoint.setup() });
    if (action === "migrate") {
      const origin = new URL(req.url).origin;
      await fetch(`${origin}/.netlify/functions/sharepoint-migrate-background`, { method: "POST", body: "{}" });
      return json({ ok: true, started: true });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/sharepoint" };
