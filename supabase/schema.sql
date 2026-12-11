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
