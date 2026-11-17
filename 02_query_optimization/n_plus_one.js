const { createClient } = require('../db');

async function main() {
    const client = createClient();
    await client.connect();

    // Setup: orders table, 3 orders per user for the first 1000 users
    await client.query('DROP TABLE IF EXISTS orders');
    await client.query(`
    CREATE TABLE orders (
      id SERIAL PRIMARY KEY,
      user_id INT,
      amount INT
    )
  `);
    await client.query(`
    INSERT INTO orders (user_id, amount)
    SELECT u, (random() * 1000)::int
    FROM generate_series(1, 1000) AS u, generate_series(1, 3)
  `);
    await client.query('CREATE INDEX idx_orders_user_id ON orders(user_id)');
    await client.query('ANALYZE orders');

    const userIds = Array.from({ length: 1000 }, (_, i) => i + 1);

    // Approach 1: N+1 (one query per user)
    let start = process.hrtime.bigint();
    let total1 = 0;
    for (const id of userIds) {
        const res = await client.query('SELECT * FROM orders WHERE user_id = $1', [id]);
        total1 += res.rowCount;
    }
    const nPlusOneMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`N+1 (1000 queries): ${nPlusOneMs.toFixed(2)} ms (rows: ${total1})`);

    // Approach 2: one query using ANY()
    start = process.hrtime.bigint();
    const res2 = await client.query('SELECT * FROM orders WHERE user_id = ANY($1)', [userIds]);
    const oneQueryMs = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`Single query (ANY): ${oneQueryMs.toFixed(2)} ms (rows: ${res2.rowCount})`);

    console.log(`\nSingle query is ${(nPlusOneMs / oneQueryMs).toFixed(1)}x faster`);

    await client.end();
}

main().catch(console.error);