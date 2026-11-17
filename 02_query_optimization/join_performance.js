const { createClient } = require('../db');

async function explain(client, label, sql) {
    const res = await client.query('EXPLAIN (ANALYZE, COSTS OFF) ' + sql);
    console.log(`--- ${label} ---`);
    res.rows.forEach((r) => console.log(r['QUERY PLAN']));
    console.log('');
}

async function main() {
    const client = createClient();
    await client.connect();

    // Setup: 3 orders for each of the first 200,000 users (600,000 orders)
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
    FROM generate_series(1, 200000) AS u, generate_series(1, 3)
  `);
    await client.query('ANALYZE orders');

    // Query: orders of users from one city with a small id range
    const sql = `
    SELECT u.name, o.amount
    FROM users u
    JOIN orders o ON o.user_id = u.id
    WHERE u.id BETWEEN 1 AND 1000
  `;

    await explain(client, 'WITHOUT index on orders.user_id', sql);

    await client.query('CREATE INDEX idx_orders_user_id ON orders(user_id)');
    await client.query('ANALYZE orders');

    await explain(client, 'WITH index on orders.user_id', sql);

    await client.end();
}

main().catch(console.error);