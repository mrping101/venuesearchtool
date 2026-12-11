// Venue visit form. Values from the database are set with textContent / .value only.
const $ = (id) => document.getElementById(id);
const form = $("visit");
let venueId = null;
const photos = []; // {file, blob, caption}

const DETAILS = [
  ["venue_type", "Venue type"], ["owner", "Owner / managing body"],
  ["contact_name", "Contact name"], ["contact_role", "Contact role"], ["email", "Email"], ["phone", "Phone"],
  ["website", "Website"], ["booking_process", "Booking process and lead time"],
  ["max_capacity", "Max participants"], ["route_options", "Route options / lengths"], ["terrain", "Terrain"],
  ["gradient", "Gradient"], ["event_village_space", "Event village space"], ["facilities", "Facilities (toilets, power, water)"],
  ["restrictions", "Restrictions"], ["accessibility", "Accessibility"], ["accessible_toilets", "Accessible toilets"],
  ["nearest_station", "Nearest station and walk time"], ["bus_routes", "Bus routes"], ["parking", "Parking"],
  ["hire_cost", "Hire cost"], ["hire_cost_includes", "What the hire cost includes"], ["what3words", "what3words (start/finish)"],
];
const original = {};

function buildDetails(v = {}) {
  const box = $("detail-fields");
  box.replaceChildren();
  for (const [k, label] of DETAILS) {
    const l = document.createElement("label");
    l.append(label);
    const input = document.createElement(["restrictions", "facilities", "booking_process"].includes(k) ? "textarea" : "input");
    input.name = `u_${k}`;
    if (input.tagName === "TEXTAREA") input.rows = 2;
    input.value = v[k] ?? "";
    original[k] = input.value;
    l.append(input);
    box.append(l);
  }
}

function pickVenue(v) {
  venueId = v.id;
  $("picked-name").textContent = v.name;
  $("picked-where").textContent = [v.city, v.postcode].filter(Boolean).join(", ");
  $("picked").hidden = false;
  $("picker").hidden = true;
  $("new-venue").hidden = true;
  fetch(`/api/venues?id=${encodeURIComponent(v.id)}`).then((r) => r.json()).then((full) => {
    if (full.error) return;
    $("picked-name").textContent = full.name;
    $("picked-where").textContent = [full.city, full.postcode].filter(Boolean).join(", ");
    buildDetails(full);
  });
}

let timer;
$("venue-q").addEventListener("input", (e) => {
  clearTimeout(timer);
  const q = e.target.value.trim();
  timer = setTimeout(async () => {
    const list = $("venue-results");
    if (q.length < 2) return list.replaceChildren();
    const rows = await (await fetch(`/api/venues?q=${encodeURIComponent(q)}`)).json();
    list.replaceChildren(...(Array.isArray(rows) ? rows : []).map((v) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = [v.name, v.city, v.postcode].filter(Boolean).join(" · ");
      b.addEventListener("click", () => pickVenue(v));
      li.append(b);
      return li;
    }));
  }, 250);
});

$("change-venue").addEventListener("click", () => {
  venueId = null;
  $("picked").hidden = true;
  $("picker").hidden = false;
  buildDetails();
});

$("new-venue-btn").addEventListener("click", () => {
  venueId = null;
  $("new-venue").hidden = false;
  $("picker").hidden = true;
  buildDetails();
});

// Shrink photos on the phone before upload (long edge 1800px, JPEG).
async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, "image/jpeg", 0.82));
  } catch {
    return file; // e.g. HEIC on browsers that can't decode it: upload as is
  }
}

$("photos").addEventListener("change", async (e) => {
  for (const file of e.target.files) {
    const blob = await shrink(file);
    const item = { blob, caption: "" };
    photos.push(item);
    const wrap = document.createElement("div");
    wrap.className = "photo-thumb";
    const img = document.createElement("img");
    img.src = URL.createObjectURL(blob);
    const cap = document.createElement("input");
    cap.placeholder = "Caption";
    cap.addEventListener("input", () => (item.caption = cap.value));
    const rm = document.createElement("button");
    rm.type = "button"; rm.className = "linkish"; rm.textContent = "Remove";
    rm.addEventListener("click", () => { photos.splice(photos.indexOf(item), 1); wrap.remove(); });
    wrap.append(img, document.createElement("br"), cap, document.createElement("br"), rm);
    $("photo-previews").append(wrap);
  }
  e.target.value = "";
});

async function uploadPhoto(p) {
  const type = p.blob.type || "image/jpeg";
  const r = await (await fetch("/api/photo-upload", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type }) })).json();
  if (!r.signedUrl) throw new Error(r.error || "Could not prepare photo upload");
  const up = await fetch(r.signedUrl, { method: "PUT", headers: { "content-type": type }, body: p.blob });
  if (!up.ok) throw new Error("A photo failed to upload");
  return { path: r.path, caption: p.caption };
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = new FormData(form);
  const status = $("save-status");
  const btn = $("save");
  const updates = {};
  for (const [k] of DETAILS) {
    const v = (f.get(`u_${k}`) || "").trim();
    if (v && v !== original[k]) updates[k] = v;
  }
  if (!venueId) {
    for (const k of ["name", "city", "postcode"]) { const v = (f.get(`u_${k}`) || "").trim(); if (v) updates[k] = v; }
    if (!updates.name) { status.textContent = "Pick a venue, or add a new one with a name."; return; }
  }
  btn.disabled = true;
  try {
    const uploaded = [];
    for (let i = 0; i < photos.length; i++) {
      status.textContent = `Uploading photo ${i + 1} of ${photos.length}…`;
      uploaded.push(await uploadPhoto(photos[i]));
    }
    status.textContent = "Saving…";
    const r = await (await fetch("/api/visits", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      venue_id: venueId, visit_date: f.get("visit_date"), visited_by: f.get("visited_by"), rating: f.get("rating"),
      notes: f.get("notes"), suitable_for: f.getAll("suitable_for"), updates, photos: uploaded,
    }) })).json();
    if (r.error) throw new Error(r.error);
    localStorage.setItem("visitedBy", f.get("visited_by"));
    status.textContent = "Saved. Thank you! It now shows in search results.";
    form.reset();
    photos.length = 0;
    $("photo-previews").replaceChildren();
    $("change-venue").click();
    form.visit_date.valueAsDate = new Date();
    form.visited_by.value = localStorage.getItem("visitedBy") || "";
    window.scrollTo(0, 0);
  } catch (err) {
    status.textContent = `Could not save: ${err.message}`;
  }
  btn.disabled = false;
});

// Start-up: today's date, remembered name, and a venue passed in the link (?venue=id).
form.visit_date.valueAsDate = new Date();
form.visited_by.value = localStorage.getItem("visitedBy") || "";
buildDetails();
const pre = new URLSearchParams(location.search).get("venue");
if (pre) pickVenue({ id: pre, name: "Loading…" });
