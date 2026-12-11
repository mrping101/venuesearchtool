-- DRAFT schema for the venue database (Supabase / Postgres).
-- Follows the field list in "Venue database fields (draft for review)"; will change once fields are agreed.

create table venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  also_known_as text[] default '{}',
  city text,
  region text,
  postcode text,
  what3words text,
  latitude double precision,
  longitude double precision,
  venue_type text,
  owner text,
  -- contacts and booking
  contact_name text,
  contact_role text,
  email text,
  phone text,
  website text,
  booking_process text,
  -- event suitability
  event_types text[] default '{}',
  max_capacity integer,
  route_options text,
  terrain text,
  gradient text,
  event_village_space text,
  facilities text,
  restrictions text,
  -- access
  accessibility text,
  accessible_toilets text,
  nearest_station text,
  bus_routes text,
  parking text,
  -- cost
  hire_cost text,
  hire_cost_year integer,
  hire_cost_includes text,
  -- record keeping
  notes text,
  sources text[] default '{}',
  data_status text default 'from past files', -- verified | from past files | from web, unchecked
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  updated_by text
);

create table venue_event_history (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid references venues(id) on delete cascade,
  event_name text,
  year integer,
  client text,
  participants integer,
  details text,
  source_file text
);

create table venue_nearby_events (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid references venues(id) on delete cascade,
  event_name text,
  event_date date,
  organiser text,
  source_url text,
  found_at timestamptz default now()
);

create table venue_visits (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid references venues(id) on delete cascade,
  visit_date date,
  visited_by text,
  notes text,
  rating integer check (rating between 1 and 5),
  suitable_for text[] default '{}',
  confirmed_fields text[] default '{}',
  created_at timestamptz default now()
);

create table venue_photos (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid references venues(id) on delete cascade,
  visit_id uuid references venue_visits(id) on delete set null,
  storage_path text not null,
  caption text,
  created_at timestamptz default now()
);

-- Access: the website talks to the database only through Netlify functions using the
-- secret (service role) key, so row level security is on with no public policies.
alter table venues enable row level security;
alter table venue_event_history enable row level security;
alter table venue_nearby_events enable row level security;
alter table venue_visits enable row level security;
alter table venue_photos enable row level security;

create index venues_city_idx on venues (lower(city));
create index venues_postcode_idx on venues (postcode);
create index event_history_venue_idx on venue_event_history (venue_id);
create index visits_venue_idx on venue_visits (venue_id);
create index photos_venue_idx on venue_photos (venue_id);

-- Storage bucket for visit photos (public read so photos show on the search page).
insert into storage.buckets (id, name, public) values ('venue-photos', 'venue-photos', true)
on conflict (id) do nothing;
