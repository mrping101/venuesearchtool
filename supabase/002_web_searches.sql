-- Stores live web searches so the page can poll for results while the search runs.
create table if not exists web_searches (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz default now(),
  params jsonb not null,
  status text not null default 'pending', -- pending | running | done | error
  results jsonb,
  error text
);
alter table web_searches enable row level security;
