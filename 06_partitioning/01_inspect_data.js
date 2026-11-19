// 06_partitioning/01_inspect_data.js
// Goal: see how created_at is distributed in the users table,
// so we can decide how to partition it. This script only READS data.

const { createClient } = require('../db');

async function main() {
    const client = createClient();
    await client.connect();

    try {
        // 1) Overall range and total row count
        const range = await client.query(`
      SELECT
        MIN(created_at) AS oldest,
        MAX(created_at) AS newest,
        COUNT(*)        AS total_rows
      FROM users
    `);
        console.log('--- Overall range ---');
        console.table(range.rows);

        // 2) Rows per month (shows how evenly data is spread)
        const perMonth = await client.query(`
      SELECT
        TO_CHAR(DATE_TRUNC('month', created_at), 'YYYY-MM') AS month,
        COUNT(*) AS rows
      FROM users
      GROUP BY 1
      ORDER BY 1
    `);
        console.log('--- Rows per month ---');
        console.table(perMonth.rows);
    } finally {
        // Always close the connection, even if a query fails
        await client.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});