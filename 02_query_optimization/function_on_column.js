const { createClient } = require('../db');

async function timeQuery(client, label, sql) {
    const runs = [];
    for (let i = 0; i < 5; i++) {
        const start = process.hrtime.bigint();
        await client.query(sql);
        runs.push(Number(process.hrtime.bigint() - start) / 1e6);
    }
    const avg = runs.reduce((a, b) => a + b, 0) / runs.length;
    console.log(`${label}: avg ${avg.toFixed(2)} ms`);
}

async function plan(client, label, sql) {
    const res = await client.query('EXPLAIN ' + sql);
    console.log(`\n${label} plan:`);
    res.rows.slice(0, 3).forEach((r) => console.log('  ' + r['QUERY PLAN']));
}

async function main() {
    const client = createClient();
    await client.connect();

    const plain = "SELECT * FROM users WHERE email = 'user_500000@example.com'";
    const withFn = "SELECT * FROM users WHERE LOWER(email) = 'user_500000@example.com'";

    // Start clean: normal index on email only
    await client.query('DROP INDEX IF EXISTS idx_users_lower_email');
    await client.query('CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)');
    await client.query('ANALYZE users');

    console.log('--- 1. Normal index on email ---');
    await timeQuery(client, 'WHERE email = ...        ', plain);
    await timeQuery(client, 'WHERE LOWER(email) = ... ', withFn);
    await plan(client, 'LOWER(email)', withFn);

    console.log('\n--- 2. After creating expression index on LOWER(email) ---');
    await client.query('CREATE INDEX idx_users_lower_email ON users(LOWER(email))');
    await client.query('ANALYZE users');
    await timeQuery(client, 'WHERE email = ...        ', plain);
    await timeQuery(client, 'WHERE LOWER(email) = ... ', withFn);
    await plan(client, 'LOWER(email)', withFn);

    await client.end();
}

main().catch(console.error);