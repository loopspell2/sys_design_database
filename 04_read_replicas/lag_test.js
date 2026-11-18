const { Pool } = require('pg');

const base = { user: 'postgres', password: 'postgres', database: 'postgres', host: 'localhost' };
const primary = new Pool({ ...base, port: 5433, max: 10 });
const replica = new Pool({ ...base, port: 5434, max: 10 });

async function measureLag(id) {
  await primary.query('INSERT INTO test_rep VALUES ($1, $2)', [id, 'lag test']);
  const start = process.hrtime.bigint();
  let polls = 0;
  while (true) {
    polls++;
    const res = await replica.query('SELECT 1 FROM test_rep WHERE id = $1', [id]);
    if (res.rowCount > 0) break;
  }
  return { ms: Number(process.hrtime.bigint() - start) / 1e6, polls };
}

async function main() {
  console.log('--- Idle: 20 single writes ---');
  const idle = [];
  for (let i = 0; i < 20; i++) idle.push((await measureLag(1000 + i)).ms);
  console.log(`avg ${(idle.reduce((a, b) => a + b) / idle.length).toFixed(2)} ms, max ${Math.max(...idle).toFixed(2)} ms`);

  console.log('\n--- Under write load: 200k-row insert running ---');
  const load = primary.query(
    "INSERT INTO test_rep SELECT g, 'bulk' FROM generate_series(10000, 210000) g"
  );
  await new Promise((r) => setTimeout(r, 30));
  const underLoad = [];
  for (let i = 0; i < 20; i++) underLoad.push((await measureLag(5000 + i)).ms);
  await load;
  console.log(`avg ${(underLoad.reduce((a, b) => a + b) / underLoad.length).toFixed(2)} ms, max ${Math.max(...underLoad).toFixed(2)} ms`);

  await primary.end();
  await replica.end();
}

main().catch(console.error);