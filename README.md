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
