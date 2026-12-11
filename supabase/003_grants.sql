-- Newer Supabase projects don't give the API roles access to tables created in the SQL editor.
-- The site uses the secret (service_role) key, so grant that role access.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
