// GET /api/health - reports which kind of keys are configured (never the values).
import { json } from "./_db.mjs";

function keyKind(k) {
  if (!k) return "missing";
  if (k.startsWith("sb_secret_")) return "secret key (ok)";
  if (k.startsWith("sb_publishable_")) return "publishable key (wrong one: use the secret key)";
  if (k.startsWith("eyJ")) {
    try {
      const role = JSON.parse(Buffer.from(k.split(".")[1], "base64url").toString()).role;
      return role === "service_role" ? "legacy service_role key (ok)" : `legacy ${role} key (wrong one: use service_role)`;
    } catch { return "unrecognised JWT"; }
  }
  return "unrecognised format";
}

export default async () => json({
  supabase_url: process.env.SUPABASE_URL ? "set" : "missing",
  supabase_key: keyKind(process.env.SUPABASE_SECRET_KEY),
  anthropic_key: process.env.ANTHROPIC_API_KEY ? "set" : "missing",
});

export const config = { path: "/api/health" };
