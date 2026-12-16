// POST /api/web-search {area, type, date, known:[names]} -> {id}; starts a background search.
// GET  /api/web-search?id=...                          -> {status, results, error}
import { store, json } from "./_store.mjs";

export default async (req) => {
  try {
    if (req.method === "POST") {
      const body = await req.json();
      const params = {
        area: String(body.area || "").slice(0, 100),
        type: String(body.type || "").slice(0, 60),
        date: String(body.date || "").slice(0, 10),
        known: (body.known || []).slice(0, 15).map((n) => String(n).slice(0, 100)),
      };
      if (!params.area) return json({ error: "area is required" }, 400);
      const id = await store.createWebSearch(params);
      const origin = new URL(req.url).origin;
      await fetch(`${origin}/.netlify/functions/web-search-background`, {
        method: "POST",
        body: JSON.stringify({ id }),
      });
      return json({ id });
    }
    const id = new URL(req.url).searchParams.get("id");
    const { status, results, error } = await store.getWebSearch(id);
    return json({ status, results, error });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/web-search" };
