// 06_partitioning/06_out_of_range.js
// Goal: show what happens when a row's created_at has no matching partition,
// and how a DEFAULT partition solves it.
// Uses a temporary test table. Safe to re-run.

const { createClient } = require('../db');

// Try one insert and report success or the error message
async function tryInsert(client, label, date) {
    try {
        await client.query(
            `INSERT INTO users_range_test (id, name, email, age, city, created_at)
       VALUES ($1, 'Test', 'test@example.com', 30, 'Indore', $2)`,
            [Math.floor(Math.random() * 1e9), date]
        );
        console.log(`${label}: OK`);
    } catch (err) {
        console.log(`${label}: FAILED -> ${err.message}`);
    }
}

async function main() {
    const client = createClient();
    await client.connect();

    try {
        // 1) Build a small test table with ONE partition (Nov 2026 only)
        await client.query('DROP TABLE IF EXISTS users_range_test CASCADE');
        await client.query(`
      CREATE TABLE users_range_test (LIKE users_partitioned)
      PARTITION BY RANGE (created_at)
    `);
        await client.query(`
      CREATE TABLE users_range_test_2026_11 PARTITION OF users_range_test
      FOR VALUES FROM ('2026-11-01') TO ('2026-12-01')
    `);

        // 2) Insert inside the range (should work) and outside it (should fail)
        console.log('--- Without a DEFAULT partition ---');
        await tryInsert(client, 'Insert 2026-11-15 (inside range) ', '2026-11-15');
        await tryInsert(client, 'Insert 2027-01-05 (outside range)', '2027-01-05');

        // 3) Add a DEFAULT partition: it catches every row that has no other home
        await client.query(`
      CREATE TABLE users_range_test_default PARTITION OF users_range_test DEFAULT
    `);

        // 4) Try the same outside-range insert again
        console.log('\n--- With a DEFAULT partition ---');
        await tryInsert(client, 'Insert 2027-01-05 (outside range)', '2027-01-05');

        // 5) Show where each row ended up
        const result = await client.query(`
      SELECT tableoid::regclass AS partition, COUNT(*) AS rows
      FROM users_range_test
      GROUP BY 1
      ORDER BY 1
    `);
        console.log('\n--- Where the rows landed ---');
        console.table(result.rows);

        // 6) Clean up
        await client.query('DROP TABLE IF EXISTS users_range_test CASCADE');
    } finally {
        await client.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});