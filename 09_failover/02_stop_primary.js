// 09_failover/02_stop_primary.js
// Goal: stop the primary and observe both nodes for 10 seconds.
// The primary stays STOPPED when the script ends.

const { execSync } = require('child_process');
const { Client } = require('pg');

// Settings you can change
const PRIMARY = { name: 'pg_primary', port: 5433 };
const REPLICA = { name: 'pg_replica', port: 5434 };
const CHECKS = 10;          // how many times we look
const INTERVAL_MS = 1000;   // pause between looks

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Try to connect and run a query. Returns a short text result.
async function tryQuery(port, sql) {
    const client = new Client({
        host: 'localhost', port, user: 'postgres', password: 'postgres',
        database: 'postgres', connectionTimeoutMillis: 2000,
    });
    // Without this, an idle connection error could crash the script
    client.on('error', () => { });
    try {
        await client.connect();
        const res = await client.query(sql);
        return `OK (${JSON.stringify(res.rows[0])})`;
    } catch (err) {
        return `FAILED: ${err.message}`;
    } finally {
        await client.end().catch(() => { });
    }
}

async function main() {
    // 1) Stop the primary container
    console.log('Stopping pg_primary...');
    execSync(`docker stop ${PRIMARY.name}`, { stdio: 'ignore' });
    const stoppedAt = Date.now();

    // 2) Look at both nodes repeatedly
    const rows = [];
    for (let i = 1; i <= CHECKS; i++) {
        const sec = ((Date.now() - stoppedAt) / 1000).toFixed(1);
        rows.push({
            seconds_after_stop: sec,
            primary_read: await tryQuery(PRIMARY.port, 'SELECT 1 AS ok'),
            replica_read: await tryQuery(REPLICA.port, 'SELECT pg_is_in_recovery() AS in_recovery'),
            // Writing a temp table is a write operation; a replica must reject it
            replica_write: await tryQuery(REPLICA.port, 'CREATE TEMP TABLE failover_test (id int)'),
        });
        await sleep(INTERVAL_MS);
    }
    console.table(rows);
    console.log('pg_primary is still stopped. Do not restart it yet.');
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});
