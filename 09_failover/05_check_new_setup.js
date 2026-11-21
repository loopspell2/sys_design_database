// 09_failover/05_check_new_setup.js
// Goal: confirm the new primary (5451) and replica (5452) are replicating.
// Read-only. Retries for up to 60 s while the containers start.

const { Client } = require('pg');

const NODES = [
    { name: 'fo_primary', port: 5451 },
    { name: 'fo_replica', port: 5452 },
];
const DATABASE = 'failover_db';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Run one query on a node. Returns rows, or throws if the node is not ready.
async function query(port, sql) {
    const client = new Client({
        host: 'localhost', port, user: 'postgres', password: 'postgres',
        database: DATABASE, connectionTimeoutMillis: 2000,
    });
    client.on('error', () => { }); // avoid crashing on idle connection errors
    await client.connect();
    try {
        return (await client.query(sql)).rows;
    } finally {
        await client.end().catch(() => { });
    }
}

// Check one node once. Returns a result row.
async function checkNode(node) {
    const role = (await query(node.port, 'SELECT pg_is_in_recovery() AS r'))[0].r;
    const table = (await query(node.port, "SELECT to_regclass('public.events') AS t"))[0].t;

    let replication = '-';
    if (!role) {
        const rep = await query(node.port, 'SELECT state, sync_state FROM pg_stat_replication');
        replication = rep.length ? rep.map((r) => `${r.state}/${r.sync_state}`).join(', ') : 'none connected';
    }
    return {
        node: node.name,
        port: node.port,
        role: role ? 'replica' : 'primary',
        events_table: table ? 'yes' : 'no',
        replication,
    };
}

async function main() {
    // Try up to 20 times (3 s apart) until both nodes answer
    for (let attempt = 1; attempt <= 20; attempt++) {
        try {
            const rows = [];
            for (const node of NODES) rows.push(await checkNode(node));
            console.table(rows);
            return;
        } catch (err) {
            console.log(`Attempt ${attempt}: not ready yet (${err.message || 'connection refused'})`);
            await sleep(3000);
        }
    }
    console.log('Nodes did not become ready in 60 s. Check: docker logs fo_replica');
}

main();