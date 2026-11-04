const { createClient } = require('../db');

const ROWS = 10000;

async function reset(client, withIndex) {
  await client.query('DROP TABLE IF EXISTS t_wps');
  await client.query(`
    CREATE TABLE t_wps (
      id SERIAL,
      name TEXT,
      email TEXT,
      age INT,
      city TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
  if (withIndex) await client.query('CREATE INDEX ON t_wps(email)');
}

async function singleInserts(client) {
  const start = process.hrtime.bigint();
  for (let i = 1; i <= ROWS; i++) {
    await client.query(
      'INSERT INTO t_wps (name, email, age, city) VALUES ($1, $2, $3, $4)',
      [`user_${i}`, `user_${i}@example.com`, 30, 'Indore']
    );
  }
  return Number(process.hrtime.bigint() - start) / 1e9;
}

async function batchInserts(client) {
  const start = process.hrtime.bigint();
  const BATCH = 1000;
  for (let b = 0; b < ROWS; b += BATCH) {
    const values = [];
    const params = [];
    for (let i = 1; i <= BATCH; i++) {
      const n = b + i;
      const o = (i - 1) * 4;
      values.push(`($${o + 1}, $${o + 2}, $${o + 3}, $${o + 4})`);
      params.push(`user_${n}`, `user_${n}@example.com`, 30, 'Indore');
    }
    await client.query(
      `INSERT INTO t_wps (name, email, age, city) VALUES ${values.join(',')}`,
      params
    );
  }
  return Number(process.hrtime.bigint() - start) / 1e9;
}

function report(label, seconds) {
  console.log(`${label}: ${seconds.toFixed(2)} s -> ${Math.round(ROWS / seconds)} writes/sec`);
}

async function main() {
  const client = createClient();
  await client.connect();

  for (const withIndex of [false, true]) {
    console.log(`\n--- ${withIndex ? 'WITH' : 'WITHOUT'} email index (${ROWS} rows) ---`);
    await reset(client, withIndex);
    report('One row per query   ', await singleInserts(client));
    await reset(client, withIndex);
    report('1000 rows per query ', await batchInserts(client));
  }

  await client.end();
}

main().catch(console.error);