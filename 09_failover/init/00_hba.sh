#!/bin/bash
# 09_failover/init/00_hba.sh
# Runs once on the first start of fo_primary.
# Adds a rule so the replica can connect for replication.

echo "host replication replicator all scram-sha-256" >> "$PGDATA/pg_hba.conf"