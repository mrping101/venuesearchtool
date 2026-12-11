// POST /api/web-search {area, type, date, known:[names]} -> {id}; starts a background search.
// GET  /api/web-search?id=...                          -> {status, results, error}
import { db, json } from "./_db.mjs";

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
      const { data, error } = await db().from("web_searches").insert({ params }).select("id").single();
      if (error) throw error;
      const origin = new URL(req.url).origin;
      await fetch(`${origin}/.netlify/functions/web-search-background`, {
        method: "POST",
        body: JSON.stringify({ id: data.id }),
      });
      return json({ id: data.id });
    }
    const id = new URL(req.url).searchParams.get("id");
    const { data, error } = await db().from("web_searches").select("status, results, error").eq("id", id).single();
    if (error) throw error;
    return json(data);
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/web-search" };
