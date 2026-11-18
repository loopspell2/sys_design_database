require('dotenv').config();
const { Pool } = require('pg');

const config = {
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT),
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
};

// Test 1: queueing
async function testQueue() {
    console.log('--- Test 1: pool size 2, 6 queries of 1 second each ---');
    const pool = new Pool({ ...config, max: 2 });
    pool.on('error', (err) => console.error('Idle client error:', err.message));

    await Promise.all([pool.query('SELECT 1'), pool.query('SELECT 1')]); // warm up

    const start = Date.now();
    const tasks = Array.from({ length: 6 }, (_, i) =>
        pool.query('SELECT pg_sleep(1)').then(() => {
            const sec = ((Date.now() - start) / 1000).toFixed(1);
            console.log(`Query ${i + 1} finished at ${sec} s`);
        })
    );

    // Look at the pool right after sending
    console.log(
        `Right after sending -> total: ${pool.totalCount}, idle: ${pool.idleCount}, waiting: ${pool.waitingCount}`
    );

    await Promise.all(tasks);
    await pool.end();
}

// Test 2: connection timeout
async function testTimeout() {
    console.log('\n--- Test 2: pool size 1, timeout 500 ms, 2 queries of 2 seconds ---');
    const pool = new Pool({ ...config, max: 1, connectionTimeoutMillis: 500 });
    pool.on('error', (err) => console.error('Idle client error:', err.message));

    await pool.query('SELECT 1'); // warm up

    const results = await Promise.allSettled([
        pool.query('SELECT pg_sleep(2)'),
        pool.query('SELECT pg_sleep(2)'),
    ]);

    results.forEach((r, i) => {
        if (r.status === 'fulfilled') console.log(`Query ${i + 1}: OK`);
        else console.log(`Query ${i + 1}: FAILED -> ${r.reason.message}`);
    });

    await pool.end();
}

async function main() {
    await testQueue();
    await testTimeout();
}

main().catch(console.error);
