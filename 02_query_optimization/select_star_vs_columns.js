const { createClient } = require('../db');

async function timeQuery(client, label, sql) {
    const runs = [];
    for (let i = 0; i < 5; i++) {
        const start = process.hrtime.bigint();
        const res = await client.query(sql);
        runs.push(Number(process.hrtime.bigint() - start) / 1e6);
        if (i === 0) var rowCount = res.rowCount;
    }
    const avg = runs.reduce((a, b) => a + b, 0) / runs.length;
    console.log(`${label}: avg ${avg.toFixed(2)} ms over 5 runs (rows: ${rowCount})`);
}

async function main() {
    const client = createClient();
    await client.connect();

    await timeQuery(client, 'SELECT *          ', 'SELECT * FROM users LIMIT 100000');
    await timeQuery(client, 'SELECT id, email  ', 'SELECT id, email FROM users LIMIT 100000');
    await timeQuery(client, 'SELECT id         ', 'SELECT id FROM users LIMIT 100000');

    await client.end();
}

main().catch(console.error);