// 06_partitioning/04_partition_pruning.js
// Goal: show partition pruning. When the WHERE clause uses created_at,
// Postgres scans only the matching partition(s), not all 13.

const { createClient } = require('../db');

// Run EXPLAIN ANALYZE and return the plan text, execution time,
// and how many partitions were scanned.
async function explain(client, sql) {
    const res = await client.query(`EXPLAIN (ANALYZE, COSTS OFF) ${sql}`);
    const lines = res.rows.map((r) => r['QUERY PLAN']);
    const plan = lines.join('\n');

    // Count lines that scan a partition (table names start with users_p_)
    const scanned = lines.filter((l) => /on users_p_\d{4}_\d{2}/.test(l)).length;

    // Last line looks like "Execution Time: 12.345 ms"
    const timeLine = lines.find((l) => l.includes('Execution Time'));
    return { plan, scanned, timeLine };
}

async function main() {
    const client = createClient();
    await client.connect();

    try {
        // Make sure the table has fresh statistics
        await client.query('ANALYZE users_partitioned');

        // --- Test 1: filter on the partition key (created_at), one month ---
        const q1 = `
      SELECT COUNT(*) FROM users_partitioned
      WHERE created_at >= '2026-06-01' AND created_at < '2026-07-01'
    `;
        const r1 = await explain(client, q1);
        console.log('=== Test 1: filter ON created_at (partition key) ===');
        console.log(r1.plan);
        console.log(`Partitions scanned: ${r1.scanned} of 13`);
        console.log(r1.timeLine);

        // --- Test 2: filter on a NON-partition column (age) ---
        // Postgres cannot prune, because age says nothing about which
        // partition a row lives in. It must scan all 13.
        const q2 = `
      SELECT COUNT(*) FROM users_partitioned
      WHERE age = 30
    `;
        const r2 = await explain(client, q2);
        console.log('\n=== Test 2: filter on age (NOT the partition key) ===');
        console.log(`Partitions scanned: ${r2.scanned} of 13`);
        console.log(r2.timeLine);

        // --- Test 3: for comparison, ~85k rows from the unpartitioned table ---
        // Different filter (id range) but similar number of rows returned.
        const q3 = `
      SELECT COUNT(*) FROM users
      WHERE id BETWEEN 1 AND 85000
    `;
        const r3 = await explain(client, q3);
        console.log('\n=== Test 3: users (unpartitioned), id range ~85k rows ===');
        console.log(r3.plan);
        console.log(r3.timeLine);
    } finally {
        await client.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});