// Picks where venue data lives. DATA_BACKEND=sharepoint switches to SharePoint Lists;
// anything else uses Supabase.
import * as supabase from "./_store_supabase.mjs";
import * as sharepoint from "./_store_sharepoint.mjs";

export const backend = (process.env.DATA_BACKEND || "").toLowerCase() === "sharepoint" ? "sharepoint" : "supabase";
export const store = backend === "sharepoint" ? sharepoint : supabase;
export { supabase, sharepoint };

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}
