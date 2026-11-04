require('dotenv').config();
const { Client } = require('pg');

function createClient(database) {
  return new Client({
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT),
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: database || process.env.PGDATABASE,
  });
}

async function timeQuery(client, label, sql) {
  const start = process.hrtime.bigint();
  const res = await client.query(sql);
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  console.log(`${label}: ${ms.toFixed(2)} ms (rows: ${res.rowCount})`);
  return ms;
}

module.exports = { createClient, timeQuery };