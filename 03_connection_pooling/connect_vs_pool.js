require('dotenv').config();
const { Client, Pool } = require('pg');

const REQUESTS = 200;

const config = {
  host: process.env.PGHOST,
  port: Number(process.env.PGPORT),
  user: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  database: process.env.PGDATABASE,
};

// Approach 1: new connection for every query
async function newConnectionEachTime() {
  const start = process.hrtime.bigint();
  for (let i = 0; i < REQUESTS; i++) {
    const client = new Client(config);
    await client.connect();
    await client.query('SELECT * FROM users WHERE id = $1', [i + 1]);
    await client.end();
  }
  return Number(process.hrtime.bigint() - start) / 1e6;
}

// Approach 2: reuse connections from a pool
async function usePool() {
  const pool = new Pool({ ...config, max: 10 });
  const start = process.hrtime.bigint();
  for (let i = 0; i < REQUESTS; i++) {
    await pool.query('SELECT * FROM users WHERE id = $1', [i + 1]);
  }
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  await pool.end();
  return ms;
}

async function main() {
  const t1 = await newConnectionEachTime();
  console.log(`New connection per query: ${t1.toFixed(2)} ms (${(t1 / REQUESTS).toFixed(2)} ms/query)`);

  const t2 = await usePool();
  console.log(`Pool (max 10)           : ${t2.toFixed(2)} ms (${(t2 / REQUESTS).toFixed(2)} ms/query)`);

  console.log(`\nPool is ${(t1 / t2).toFixed(1)}x faster`);
}

main().catch(console.error);