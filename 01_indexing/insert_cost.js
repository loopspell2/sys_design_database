const { createClient } = require('../db');

const INSERT_SQL = (table) => `
  INSERT INTO ${table} (name, email, age, city)
  SELECT
    'user_' || i,
    'user_' || i || '@example.com',
    (random() * 60 + 18)::int,
    'Indore'
  FROM generate_series(1, 100000) AS i
`;

async function timeInsert(client, label, table) {
  const start = process.hrtime.bigint();
  await client.query(INSERT_SQL(table));
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  console.log(`${label}: ${ms.toFixed(2)} ms`);
}

async function main() {
  const client = createClient();
  await client.connect();

  // Create 3 identical tables
  for (const t of ['t_no_index', 't_one_index', 't_two_index']) {
    await client.query(`DROP TABLE IF EXISTS ${t}`);
    await client.query(`
      CREATE TABLE ${t} (
        id SERIAL,
        name TEXT,
        email TEXT,
        age INT,
        city TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
  }

  // Add indexes
  await client.query('CREATE INDEX ON t_one_index(email)');
  await client.query('CREATE INDEX ON t_two_index(email)');
  await client.query('CREATE INDEX ON t_two_index(name)');

  console.log('Inserting 100,000 rows into each table...\n');
  await timeInsert(client, 'No index   ', 't_no_index');
  await timeInsert(client, 'One index  ', 't_one_index');
  await timeInsert(client, 'Two indexes', 't_two_index');

  await client.end();
}

main().catch(console.error);