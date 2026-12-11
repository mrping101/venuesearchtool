// Background function (up to 15 minutes): asks Claude to research venues on the web
// and stores the results in the web_searches table for the page to pick up.
import Anthropic from "@anthropic-ai/sdk";
import { db } from "./_db.mjs";

const SYSTEM = `You research venues for outdoor mass-participation events in the UK (5k/10k runs, walks, treks, obstacle events) for an events agency.
Use web search. Prefer official venue, council and event organiser pages. Never invent contact details, prices or dates: leave a field empty if you could not find it.
Reply with ONLY a JSON object, no other text, in this shape:
{"venues":[{"name":"","city":"","postcode":"","venue_type":"","why_suitable":"","past_events":["event name (year)"],
"owner":"","contact_name":"","email":"","phone":"","website":"","accessibility":"","public_transport":"","parking":"",
"hire_cost":"","terrain":"","capacity":"","nearby_events":[{"name":"","date":"YYYY-MM-DD","url":""}],"sources":["https://..."]}],
"known_venue_events":[{"venue":"","name":"","date":"YYYY-MM-DD","url":""}],
"summary":""}`;

function prompt(p) {
  const lines = [
    `Find up to 8 venues in or near ${p.area} that suit a ${p.type || "outdoor participation event"}.`,
    `Favour venues that have hosted similar events (parkruns, charity runs or walks, races) and say which.`,
  ];
  if (p.known.length) lines.push(`We already know these venues, so do not list them as new venues: ${p.known.join("; ")}.`);
  if (p.date) {
    lines.push(`Our event date is ${p.date}. For each venue you list, find other events on or within 14 days of that date and put them in nearby_events.`);
    if (p.known.length) lines.push(`Also check the known venues above for events within 14 days of ${p.date} and list any in known_venue_events.`);
  }
  lines.push("Keep why_suitable to one or two sentences.");
  return lines.join("\n");
}

function parseJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("No JSON in the research answer");
  return JSON.parse(text.slice(start, end + 1));
}

export default async (req) => {
  const { id } = await req.json();
  const supabase = db();
  const { data: row } = await supabase.from("web_searches").select("params").eq("id", id).single();
  if (!row) return;
  await supabase.from("web_searches").update({ status: "running" }).eq("id", id);
  try {
    const client = new Anthropic(); // reads ANTHROPIC_API_KEY
    const messages = [{ role: "user", content: prompt(row.params) }];
    let response;
    // Server-side web search can pause long turns; continue until Claude finishes.
    for (let i = 0; i < 5; i++) {
      response = await client.beta.messages
        .stream({
          model: "claude-opus-5-5",
          max_tokens: 32000,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "medium" },
          system: SYSTEM,
          tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 25, user_location: { type: "approximate", country: "GB" } }],
          messages,
        })
        .finalMessage();
      if (response.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: response.content });
    }
    if (response.stop_reason === "refusal") throw new Error("The research request was declined");
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const results = parseJson(text);
    await supabase.from("web_searches").update({ status: "done", results }).eq("id", id);
  } catch (e) {
    await supabase.from("web_searches").update({ status: "error", error: String(e.message || e).slice(0, 500) }).eq("id", id);
  }
};
