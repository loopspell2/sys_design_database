const { createClient } = require('../db');

async function main() {
  const client = createClient();
  await client.connect();

  const res = await client.query(`
    SELECT
      pg_size_pretty(pg_relation_size('users'))        AS table_size,
      pg_size_pretty(pg_indexes_size('users'))         AS all_indexes_size,
      pg_size_pretty(pg_total_relation_size('users'))  AS total_size,
      pg_size_pretty(pg_relation_size('idx_users_email')) AS email_index_size,
      pg_size_pretty(pg_relation_size('users_pkey'))   AS pkey_index_size,
      pg_relation_size('users')                        AS table_bytes,
      (SELECT COUNT(*) FROM users)                     AS row_count
  `);

  const r = res.rows[0];
  console.log('Table (heap) size   :', r.table_size);
  console.log('Email index size    :', r.email_index_size);
  console.log('Primary key index   :', r.pkey_index_size);
  console.log('All indexes size    :', r.all_indexes_size);
  console.log('Total (table+index) :', r.total_size);
  console.log('Avg bytes per row   :', (Number(r.table_bytes) / Number(r.row_count)).toFixed(1));

  await client.end();
}

main().catch(console.error);