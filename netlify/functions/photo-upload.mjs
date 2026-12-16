// POST /api/photo-upload (body: the image bytes, content-type: image/...) -> {path}
// The visit page shrinks photos on the phone first, so they stay well under the 4 MB limit.
import { store, json } from "./_store.mjs";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const type = (req.headers.get("content-type") || "").split(";")[0];
    const ext = EXT[type];
    if (!ext) return json({ error: "Photos must be JPEG, PNG, WebP or HEIC" }, 400);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length > 4 * 1024 * 1024) return json({ error: "Photo is too large (over 4 MB)" }, 413);
    const path = `visits/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
    await store.uploadPhoto(path, bytes, type);
    return json({ path });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/photo-upload" };
