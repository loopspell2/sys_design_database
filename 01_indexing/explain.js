const { createClient } = require('../db');

async function explain(client, label, sql) {
  const res = await client.query('EXPLAIN ANALYZE ' + sql);
  console.log(`--- ${label} ---`);
  res.rows.forEach((r) => console.log(r['QUERY PLAN']));
  console.log('');
}

async function main() {
  const client = createClient();
  await client.connect();

  const sql = "SELECT * FROM users WHERE email = 'user_500000@example.com'";

  await client.query('DROP INDEX IF EXISTS idx_users_email');
  await explain(client, 'WITHOUT INDEX', sql);

  await client.query('CREATE INDEX idx_users_email ON users(email)');
  await explain(client, 'WITH INDEX', sql);

  await client.end();
}

main().catch(console.error);