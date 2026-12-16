// GET /api/photo?path=visits/... - redirects to a short-lived link to the photo.
import { store, json } from "./_store.mjs";

export default async (req) => {
  const path = new URL(req.url).searchParams.get("path") || "";
  if (!/^visits\/[\w-]+\/[\w-]+\.(jpg|png|webp|heic)$/.test(path)) return json({ error: "bad path" }, 400);
  try {
    const url = await store.photoUrl(path);
    return new Response(null, { status: 302, headers: { location: url, "cache-control": "private, max-age=300" } });
  } catch (e) {
    return json({ error: String(e.message || e) }, 404);
  }
};

export const config = { path: "/api/photo" };
