// 06_partitioning/03_fill_partitioned_table.js
// Goal: copy 1M rows from users into users_partitioned,
// with a RANDOM created_at spread over ~12 months.
// Safe to re-run: it empties the table first.

const { createClient } = require('../db');

async function main() {
    const client = createClient();
    await client.connect();

    try {
        // 1) Empty the table so re-running does not create duplicates
        await client.query('TRUNCATE users_partitioned');

        // 2) Copy all rows. Everything is the same as users,
        //    except created_at, which becomes a random time
        //    between 2025-11-05 and 2026-11-04.
        //    random() gives 0..1, multiplied by 365 days = random offset.
        console.log('Copying 1M rows... please wait.');
        const start = Date.now();
        await client.query(`
      INSERT INTO users_partitioned (id, name, email, age, city, created_at)
      SELECT
        id, name, email, age, city,
        TIMESTAMP '2025-11-05 00:00:00'
          + random() * INTERVAL '364 days'
      FROM users
    `);
        console.log(`Copy finished in ${((Date.now() - start) / 1000).toFixed(1)} s`);

        // 3) Update planner statistics so later EXPLAIN plans are accurate
        await client.query('ANALYZE users_partitioned');

        // 4) Show how many rows each partition received.
        //    tableoid::regclass tells us which partition a row is stored in.
        const result = await client.query(`
      SELECT tableoid::regclass AS partition, COUNT(*) AS rows
      FROM users_partitioned
      GROUP BY 1
      ORDER BY 1
    `);
        console.log('--- Rows per partition ---');
        console.table(result.rows);
    } finally {
        await client.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});