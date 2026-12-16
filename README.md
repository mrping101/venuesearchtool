# Venue Search Tool

A web tool to help the Massive team find venues for outdoor events (5k/10k runs, walks, treks),
and to record venue visits so the database gets richer over time.

## Planned pieces

1. **Venue database** (Supabase): venues, past events, nearby events, visits and photos. Draft schema in `supabase/schema.sql`.
2. **Web research**: live web search for venues and nearby events, via the Claude API in a Netlify function.
3. **Search page**: search by event type, area and date; database results first, then unchecked web suggestions.
4. **Venue visit page**: phone-friendly form to add notes and photos from site visits.

Hosted on Netlify (`public/` is the site, `netlify/functions/` the server code). Open access for now; a login can be added later.

## Importing the existing spreadsheet

```
python3 -I scripts/import_spreadsheet.py Massive_Master_Venue_Database.xlsx data/
```

Merges duplicate rows into one venue each (keeping each row as event history) and writes
`data/venues.json` and `data/venues_clean.xlsx`. Data files are not committed to the repository.

## Setup

Netlify environment variables:

- `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (Supabase: Project Settings → API Keys)
- `ANTHROPIC_API_KEY` (for the live web search)

Database: run `supabase/schema.sql`, then `supabase/002_web_searches.sql`, in the Supabase SQL Editor.

## How web search works

The search page calls `/api/web-search`, which records the request and starts
`web-search-background` (a Netlify background function, up to 15 minutes). That function asks
Claude (with web search) for venues and nearby events and stores the JSON result; the page polls
until it's ready. Web results can be saved into the database, marked "from web, unchecked".

## Moving the data to SharePoint

The site can store everything in SharePoint Lists instead of Supabase (`netlify/functions/_store_sharepoint.mjs`).

1. An Entra ID app registration with Microsoft Graph application permission `Sites.Selected`
   (admin consent) and write access granted to the target site.
2. Netlify env vars: `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `SHAREPOINT_SITE_URL`.
3. `POST /api/sharepoint {"action":"setup"}` creates the lists and the "Venue Photos" library.
4. `POST /api/sharepoint {"action":"migrate"}` copies everything from Supabase (only into an empty Venues list).
   `GET /api/sharepoint` shows item counts.
5. Set `DATA_BACKEND=sharepoint` in Netlify and redeploy to switch the site over.
