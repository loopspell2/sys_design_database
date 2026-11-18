const { Pool } = require('pg');

const base = { user: 'postgres', password: 'postgres', database: 'postgres', host: 'localhost' };

const primary = new Pool({ ...base, port: 5433, max: 10 });
const replica = new Pool({ ...base, port: 5434, max: 10 });

async function main() {
    // Write goes to primary
    await primary.query('INSERT INTO test_rep VALUES ($1, $2)', [3, 'written via Node.js']);
    console.log('Write sent to primary (port 5433)');

    // Read goes to replica
    const res = await replica.query('SELECT * FROM test_rep ORDER BY id');
    console.log('Read from replica (port 5434):');
    console.table(res.rows);

    // Confirm which server answered each query
    const p = await primary.query('SELECT pg_is_in_recovery() AS is_replica');
    const r = await replica.query('SELECT pg_is_in_recovery() AS is_replica');
    console.log('Primary is_replica:', p.rows[0].is_replica);
    console.log('Replica is_replica:', r.rows[0].is_replica);

    await primary.end();
    await replica.end();
}

main().catch(console.error);