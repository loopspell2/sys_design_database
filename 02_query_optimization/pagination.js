const { createClient } = require('../db');

async function timeQuery(client, label, sql, params = []) {
  const runs = [];
  for (let i = 0; i < 5; i++) {
    const start = process.hrtime.bigint();
    await client.query(sql, params);
    runs.push(Number(process.hrtime.bigint() - start) / 1e6);
  }
  const avg = runs.reduce((a, b) => a + b, 0) / runs.length;
  console.log(`${label}: avg ${avg.toFixed(2)} ms`);
}

async function main() {
  const client = createClient();
  await client.connect();

  const PAGE = 20;
  const pages = [1, 1000, 25000, 45000]; // page numbers to test

  for (const p of pages) {
    const offset = (p - 1) * PAGE;
    const lastId = offset; // ids are 1..1,000,000, so the last id of the previous page = offset

    console.log(`\n--- Page ${p} (skipping ${offset} rows) ---`);
    await timeQuery(
      client,
      'OFFSET  ',
      'SELECT id, name FROM users ORDER BY id LIMIT $1 OFFSET $2',
      [PAGE, offset]
    );
    await timeQuery(
      client,
      'KEYSET  ',
      'SELECT id, name FROM users WHERE id > $1 ORDER BY id LIMIT $2',
      [lastId, PAGE]
    );
  }

  await client.end();
}

main().catch(console.error);