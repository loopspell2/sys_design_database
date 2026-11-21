// 09_failover/01_check_state.js
// Goal: see the starting state of the primary and replica before failover tests.
// This script only READS. It does not change anything.

const { Client } = require('pg');

// Settings you can change
const NODES = [
  { name: 'pg_primary', port: 5433 },
  { name: 'pg_replica', port: 5434 },
];
const DATABASE = 'postgres'; // default database, exists on every Postgres server

// Connect to one node and return its role, or DOWN if unreachable
async function checkNode(node) {
  const client = new Client({
    host: 'localhost',
    port: node.port,
    user: 'postgres',
    password: 'postgres',
    database: DATABASE,
    connectionTimeoutMillis: 3000, // do not wait forever if the node is down
  });

  try {
    await client.connect();

    // pg_is_in_recovery() = true on a replica, false on a primary
    const res = await client.query('SELECT pg_is_in_recovery() AS in_recovery');
    const inRecovery = res.rows[0].in_recovery;

    // Only a primary can list its connected replicas
    let replicas = '-';
    if (!inRecovery) {
      const rep = await client.query(
        'SELECT client_addr, state, sync_state FROM pg_stat_replication'
      );
      replicas = rep.rows.length === 0
        ? 'none connected'
        : rep.rows.map((r) => `${r.state}/${r.sync_state}`).join(', ');
    }

    return {
      node: node.name,
      port: node.port,
      status: 'UP',
      role: inRecovery ? 'replica' : 'primary',
      replicas,
    };
  } catch (err) {
    return {
      node: node.name,
      port: node.port,
      status: 'DOWN',
      role: '-',
      replicas: err.message,
    };
  } finally {
    await client.end().catch(() => {}); // ignore errors when closing a dead connection
  }
}

async function main() {
  const rows = [];
  for (const node of NODES) {
    rows.push(await checkNode(node));
  }
  console.table(rows);
}

main();