// 06_partitioning/02_create_partitioned_table.js
// Goal: create an EMPTY users_partitioned table, split by month on created_at.
// Safe to re-run: it drops and recreates the table each time.

const { createClient } = require('../db');

// Settings you can change
const START_YEAR = 2025;
const START_MONTH = 11; // 1-12
const NUM_MONTHS = 13;  // 12 months of history + current month

async function main() {
    const client = createClient();
    await client.connect();

    try {
        // 1) Remove old version if it exists (so the script can be re-run)
        await client.query('DROP TABLE IF EXISTS users_partitioned CASCADE');

        // 2) Create the parent table.
        //    LIKE users copies the column names, types and NOT NULL rules,
        //    so we don't have to guess your column definitions.
        //    PARTITION BY RANGE means each partition holds a range of created_at.
        await client.query(`
      CREATE TABLE users_partitioned (LIKE users)
      PARTITION BY RANGE (created_at)
    `);

        // 3) Primary key must include the partition column (created_at)
        await client.query(`
      ALTER TABLE users_partitioned
      ADD PRIMARY KEY (id, created_at)
    `);

        // 4) Create one partition per month
        for (let i = 0; i < NUM_MONTHS; i++) {
            // Date.UTC handles month overflow (month 13 becomes January next year)
            const from = new Date(Date.UTC(START_YEAR, START_MONTH - 1 + i, 1))
                .toISOString().slice(0, 10);
            const to = new Date(Date.UTC(START_YEAR, START_MONTH + i, 1))
                .toISOString().slice(0, 10);

            // Name like users_p_2025_11
            const name = `users_p_${from.slice(0, 7).replace('-', '_')}`;

            // FROM is inclusive, TO is exclusive
            await client.query(`
        CREATE TABLE ${name} PARTITION OF users_partitioned
        FOR VALUES FROM ('${from}') TO ('${to}')
      `);
        }

        // 5) Verify: list the partitions Postgres now knows about
        const result = await client.query(`
      SELECT c.relname AS partition,
             pg_get_expr(c.relpartbound, c.oid) AS bounds
      FROM pg_inherits i
      JOIN pg_class c ON c.oid = i.inhrelid
      WHERE i.inhparent = 'users_partitioned'::regclass
      ORDER BY c.relname
    `);
        console.log('--- Partitions created ---');
        console.table(result.rows);
    } finally {
        await client.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});