// POST /api/photo-upload {type} -> {path, signedUrl}: a one-time URL the browser uploads a photo to
// directly, so large phone photos don't pass through the Netlify function.
import { db, json } from "./_db.mjs";

const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const { type } = await req.json();
    const ext = EXT[type];
    if (!ext) return json({ error: "Photos must be JPEG, PNG, WebP or HEIC" }, 400);
    const d = new Date().toISOString().slice(0, 10);
    const path = `visits/${d}/${crypto.randomUUID()}.${ext}`;
    const { data, error } = await db().storage.from("venue-photos").createSignedUploadUrl(path);
    if (error) throw error;
    return json({ path: data.path, signedUrl: data.signedUrl });
  } catch (e) {
    return json({ error: String(e.message || e) }, 500);
  }
};

export const config = { path: "/api/photo-upload" };
