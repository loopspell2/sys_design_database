// 09_failover/06_lost_writes.js
// Goal: measure how many confirmed writes are lost when the primary crashes
// and the async replica is promoted.
// WARNING: this kills fo_primary and promotes fo_replica (one-way).
// To repeat the test, rebuild with: docker compose -f 09_failover/docker-compose.yml down -v

const { execSync } = require('child_process');
const { Client } = require('pg');

const PRIMARY_PORT = 5451;
const REPLICA_PORT = 5452;
const DATABASE = 'failover_db';
const WRITE_SECONDS = 3; // how long to write before the crash

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeClient(port) {
    const c = new Client({
        host: 'localhost', port, user: 'postgres', password: 'postgres',
        database: DATABASE, connectionTimeoutMillis: 3000,
    });
    c.on('error', () => { }); // ignore errors from dead connections
    return c;
}

async function main() {
    const primary = makeClient(PRIMARY_PORT);
    await primary.connect();

    // 1) Write rows one by one. lastConfirmed = last id the primary told us it saved.
    let lastConfirmed = 0;
    let writing = true;
    const writer = (async () => {
        while (writing) {
            try {
                const res = await primary.query(
                    "INSERT INTO events (note) VALUES ('row') RETURNING id"
                );
                lastConfirmed = res.rows[0].id;
            } catch (err) {
                break; // primary died: stop writing
            }
        }
    })();

    // 2) Let it write for a few seconds, then crash the primary
    await sleep(WRITE_SECONDS * 1000);
    console.log('Killing fo_primary (hard crash)...');
    execSync('docker kill fo_primary', { stdio: 'ignore' });
    writing = false;
    await writer;
    console.log(`Last write confirmed to the app: id ${lastConfirmed}`);

    // 3) Promote the replica
    const replica = makeClient(REPLICA_PORT);
    await replica.connect();
    await replica.query('SELECT pg_promote(wait => true, wait_seconds => 30)');
    console.log('Replica promoted.');

    // 4) Count what survived
    const res = await replica.query('SELECT COUNT(*) AS n, MAX(id) AS max_id FROM events');
    const survived = Number(res.rows[0].n);
    await replica.end();

    console.table([{
        confirmed_by_primary: lastConfirmed,
        rows_on_new_primary: survived,
        lost_writes: lastConfirmed - survived,
    }]);
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});