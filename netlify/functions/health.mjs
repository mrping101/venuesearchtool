// GET /api/health - reports which data store and keys are configured (never the values).
import { backend, json } from "./_store.mjs";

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
const set = (v) => (process.env[v] ? "set" : "missing");

export default async () => json({
  data_backend: backend,
  supabase_url: set("SUPABASE_URL"),
  supabase_key: keyKind(process.env.SUPABASE_SECRET_KEY),
  anthropic_key: set("ANTHROPIC_API_KEY"),
  ms_tenant_id: set("MS_TENANT_ID"),
  ms_client_id: set("MS_CLIENT_ID"),
  ms_client_secret: set("MS_CLIENT_SECRET"),
  sharepoint_site_url: set("SHAREPOINT_SITE_URL"),
});

export const config = { path: "/api/health" };
