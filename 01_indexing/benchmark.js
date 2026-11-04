const { createClient, timeQuery } = require('../db');

async function main() {
  const client = createClient();
  await client.connect();

  const sql = "SELECT * FROM users WHERE email = 'user_500000@example.com'";

  // Make sure we start without the index
  await client.query('DROP INDEX IF EXISTS idx_users_email');

  console.log('--- BEFORE INDEX ---');
  await timeQuery(client, 'Run 1', sql);
  await timeQuery(client, 'Run 2', sql);
  await timeQuery(client, 'Run 3', sql);

  console.log('\nCreating index...');
  const start = process.hrtime.bigint();
  await client.query('CREATE INDEX idx_users_email ON users(email)');
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  console.log(`Index created in ${ms.toFixed(2)} ms`);

  console.log('\n--- AFTER INDEX ---');
  await timeQuery(client, 'Run 1', sql);
  await timeQuery(client, 'Run 2', sql);
  await timeQuery(client, 'Run 3', sql);

  await client.end();
}

main().catch(console.error);