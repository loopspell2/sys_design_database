// 09_failover/03_promote_replica.js
// Goal: promote the replica to primary and prove it accepts writes.
// WARNING: this is a one-way step. The replica stops following the old primary.

const { Client } = require('pg');

const REPLICA_PORT = 5434;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Connect to the replica's database. dbName is a parameter because
// we use 'postgres' for admin checks and 'scaling_test' for the data check.
async function connect(dbName) {
    const client = new Client({
        host: 'localhost', port: REPLICA_PORT, user: 'postgres',
        password: 'postgres', database: dbName, connectionTimeoutMillis: 3000,
    });
    await client.connect();
    return client;
}

async function main() {
    const admin = await connect('postgres');

    try {
        // 1) Promote. wait_seconds = 0 means "return immediately",
        //    and we poll ourselves below so we can measure the time.
        const start = Date.now();
        await admin.query('SELECT pg_promote(wait => false)');
        console.log('pg_promote() called. Waiting for recovery to end...');

        // 2) Poll until the node says it is no longer a replica
        let promoted = false;
        for (let i = 0; i < 50 && !promoted; i++) {
            const res = await admin.query('SELECT pg_is_in_recovery() AS r');
            promoted = res.rows[0].r === false;
            if (!promoted) await sleep(200);
        }
        console.log(`Promoted: ${promoted} (took about ${Date.now() - start} ms)`);

        // 3) Prove writes work now
        await admin.query('CREATE TABLE IF NOT EXISTS failover_proof (id serial PRIMARY KEY, note text)');
        const ins = await admin.query(
            "INSERT INTO failover_proof (note) VALUES ('written after promotion') RETURNING id"
        );
        console.log(`Write after promotion: OK (row id ${ins.rows[0].id})`);
    } finally {
        await admin.end();
    }

    // 4) Data check: how many users does the new primary have?
    //    NOTE: this assumes the replica database is named scaling_test.
    try {
        const data = await connect('scaling_test');
        const count = await data.query('SELECT COUNT(*) AS n FROM users');
        console.log(`users rows on the new primary: ${count.rows[0].n}`);
        await data.end();
    } catch (err) {
        console.log(`Data check skipped: ${err.message}`);
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});