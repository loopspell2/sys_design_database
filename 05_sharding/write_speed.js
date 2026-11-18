const { Pool } = require('pg');
const { shards, getShard, closeAll } = require('./shards');

const TOTAL = 30000;
const WORKERS = 30;

const base = { user: 'postgres', password: 'postgres', database: 'postgres', host: 'localhost' };
const single = new Pool({ ...base, port: 5433, max: WORKERS });

const SQL = 'INSERT INTO bench_users (id, name, city) VALUES ($1, $2, $3)';

// Create a fresh table on a given pool
async function resetTable(pool) {
    await pool.query('DROP TABLE IF EXISTS bench_users');
    await pool.query('CREATE TABLE bench_users (id INT PRIMARY KEY, name TEXT, city TEXT)');
}

// Run inserts using many workers in parallel.
// getPool(id) decides which server receives each insert.
async function runInserts(getPool) {
    let nextId = 1;
    const start = process.hrtime.bigint();

    async function worker() {
        while (true) {
            const id = nextId++;
            if (id > TOTAL) return;
            await getPool(id).query(SQL, [id, `user_${id}`, 'Indore']);
        }
    }

    await Promise.all(Array.from({ length: WORKERS }, worker));
    return Number(process.hrtime.bigint() - start) / 1e9;
}

function report(label, sec) {
    console.log(`${label}: ${sec.toFixed(2)} s -> ${Math.round(TOTAL / sec)} writes/sec`);
}

async function main() {
    // Test 1: everything goes to one server
    await resetTable(single);
    const t1 = await runInserts(() => single);
    report('Unsharded (1 server) ', t1);

    // Test 2: spread across 3 shards
    for (const s of shards) await resetTable(s);
    const t2 = await runInserts((id) => getShard(id));
    report('Sharded   (3 servers)', t2);

    console.log(`\nSharded is ${(t1 / t2).toFixed(2)}x the speed of unsharded`);

    await single.end();
    await closeAll();
}

main().catch(console.error);