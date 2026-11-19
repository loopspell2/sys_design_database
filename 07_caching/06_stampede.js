// 07_caching/06_stampede.js
// Goal: show a cache stampede and fix it with a simple Redis lock.
// 20 concurrent requests ask for the same expired key.

const { createClient: createRedis } = require('redis');
const { Pool } = require('pg');
require('dotenv').config();

const KEY = 'stats:users_per_city';
const LOCK_KEY = 'lock:users_per_city';
const TTL_SECONDS = 60;
const CONCURRENT = 20;

let dbQueries = 0; // counts how many times we hit Postgres

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The heavy query. Counts every call so we can compare the two runs.
async function runHeavyQuery(pool) {
    dbQueries++;
    const res = await pool.query(`
    SELECT city, COUNT(*) AS users FROM users GROUP BY city ORDER BY users DESC
  `);
    return res.rows;
}

// Version 1: plain cache-aside (no protection)
async function readUnprotected(redis, pool) {
    const cached = await redis.get(KEY);
    if (cached !== null) return JSON.parse(cached);

    const rows = await runHeavyQuery(pool);
    await redis.set(KEY, JSON.stringify(rows), { EX: TTL_SECONDS });
    return rows;
}

// Version 2: only the request that gets the lock rebuilds the cache
async function readWithLock(redis, pool) {
    while (true) {
        const cached = await redis.get(KEY);
        if (cached !== null) return JSON.parse(cached);

        // NX = set only if the lock does not exist. EX = lock auto-expires
        // after 10 s, so a crashed request cannot block everyone forever.
        const gotLock = await redis.set(LOCK_KEY, '1', { NX: true, EX: 10 });

        if (gotLock) {
            try {
                const rows = await runHeavyQuery(pool);
                await redis.set(KEY, JSON.stringify(rows), { EX: TTL_SECONDS });
                return rows;
            } finally {
                await redis.del(LOCK_KEY); // release the lock
            }
        }
        // Someone else is rebuilding: wait a little, then check the cache again
        await sleep(50);
    }
}

// Fire N reads at the same time and report DB queries and total time
async function runTest(label, readFn, redis, pool) {
    await redis.del([KEY, LOCK_KEY]); // simulate an expired cache
    dbQueries = 0;

    const start = Date.now();
    await Promise.all(Array.from({ length: CONCURRENT }, () => readFn(redis, pool)));
    const ms = Date.now() - start;

    return { mode: label, concurrent_requests: CONCURRENT, db_queries: dbQueries, total_ms: ms };
}

async function main() {
    const redis = createRedis({ url: 'redis://localhost:6379' });
    redis.on('error', (err) => console.error('Redis error:', err.message));
    await redis.connect();

    // A pool (not one client) so 20 queries can really run at the same time
    const pool = new Pool({
        host: process.env.PGHOST || 'localhost',
        port: process.env.PGPORT || 5432,
        user: process.env.PGUSER || 'postgres',
        password: process.env.PGPASSWORD || 'postgres',
        database: process.env.PGDATABASE || 'scaling_test',
        max: CONCURRENT,
    });

    try {
        const results = [];
        results.push(await runTest('no protection', readUnprotected, redis, pool));
        results.push(await runTest('with lock', readWithLock, redis, pool));
        console.table(results);
    } finally {
        await redis.del([KEY, LOCK_KEY]);
        await redis.quit();
        await pool.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});