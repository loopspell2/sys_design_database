// 06_partitioning/05_drop_old_data.js
// Goal: compare DELETE vs DROP PARTITION for removing one month of data.
// Uses a temporary test table so users_partitioned is NOT changed.
// Safe to re-run.

const { createClient } = require('../db');

// Create a fresh test table with the same structure and data
async function buildTestTable(client) {
    await client.query('DROP TABLE IF EXISTS users_drop_test CASCADE');
    await client.query(`
    CREATE TABLE users_drop_test (LIKE users_partitioned)
    PARTITION BY RANGE (created_at)
  `);
    await client.query('ALTER TABLE users_drop_test ADD PRIMARY KEY (id, created_at)');

    // Two partitions are enough: the one we will remove and one we keep
    await client.query(`
    CREATE TABLE users_drop_test_old PARTITION OF users_drop_test
    FOR VALUES FROM ('2026-06-01') TO ('2026-07-01')
  `);
    await client.query(`
    CREATE TABLE users_drop_test_keep PARTITION OF users_drop_test
    FOR VALUES FROM ('2026-07-01') TO ('2026-08-01')
  `);

    // Copy June and July rows from the real partitioned table
    await client.query(`
    INSERT INTO users_drop_test
    SELECT * FROM users_partitioned
    WHERE created_at >= '2026-06-01' AND created_at < '2026-08-01'
  `);
    await client.query('ANALYZE users_drop_test');
}

// Count rows in the old (June) partition
async function countOld(client) {
    const res = await client.query(`
    SELECT COUNT(*) AS n FROM users_drop_test
    WHERE created_at >= '2026-06-01' AND created_at < '2026-07-01'
  `);
    return res.rows[0].n;
}

async function main() {
    const client = createClient();
    await client.connect();

    try {
        // --- Method 1: DELETE ---
        await buildTestTable(client);
        console.log(`June rows before: ${await countOld(client)}`);

        let start = Date.now();
        await client.query(`
      DELETE FROM users_drop_test
      WHERE created_at >= '2026-06-01' AND created_at < '2026-07-01'
    `);
        const deleteMs = Date.now() - start;

        // Dead rows are left behind until VACUUM runs.
        // Stats can lag, so we force a stats refresh by reading pg_stat after a short wait.
        await new Promise((r) => setTimeout(r, 1500));
        const dead = await client.query(`
      SELECT n_dead_tup FROM pg_stat_user_tables
      WHERE relname = 'users_drop_test_old'
    `);
        console.log(`DELETE took:         ${deleteMs} ms`);
        console.log(`Dead rows left over: ${dead.rows[0] ? dead.rows[0].n_dead_tup : 'n/a'}`);

        // --- Method 2: DROP PARTITION ---
        await buildTestTable(client);
        console.log(`\nJune rows before: ${await countOld(client)}`);

        start = Date.now();
        await client.query('DROP TABLE users_drop_test_old');
        const dropMs = Date.now() - start;
        console.log(`DROP PARTITION took: ${dropMs} ms`);
        console.log(`June rows after: ${await countOld(client)}`);

        // --- Summary ---
        console.log('\n--- Summary ---');
        console.table([
            { method: 'DELETE', ms: deleteMs },
            { method: 'DROP PARTITION', ms: dropMs },
        ]);

        // Clean up the test table
        await client.query('DROP TABLE IF EXISTS users_drop_test CASCADE');
    } finally {
        await client.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});