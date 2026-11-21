-- 09_failover/init/01_replication.sql
-- Runs once when fo_primary starts for the first time.

-- User that the replica uses to copy the primary
CREATE ROLE replicator WITH REPLICATION LOGIN PASSWORD 'repl_pass';

-- Test table for the failover demo (created in failover_db)
\connect failover_db
CREATE TABLE events (
  id         serial PRIMARY KEY,
  note       text,
  created_at timestamptz DEFAULT now()
);