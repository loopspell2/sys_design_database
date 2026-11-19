// 07_caching/04_expensive_query.js
// Goal: show caching where it really helps: an expensive aggregation query.
// Same cache-aside pattern, but the "database read" is a heavy GROUP BY.

const { createClient: createRedis } = require('redis');
const { createClient } = require('../db');

const KEY = 'stats:users_per_city';
const TTL_SECONDS = 60;
const READS = 10;

// Cache-aside for the heavy query. Returns { rows, source }
async function getUsersPerCity(redis, pg) {
    // 1) Try the cache
    const cached = await redis.get(KEY);
    if (cached !== null) {
        return { rows: JSON.parse(cached), source: 'cache' };
    }

    // 2) Miss: run the expensive query (scans all 1M rows)
    const res = await pg.query(`
    SELECT city, COUNT(*) AS users
    FROM users
    GROUP BY city
    ORDER BY users DESC
  `);

    // 3) Store the result for next time
    await redis.set(KEY, JSON.stringify(res.rows), { EX: TTL_SECONDS });
    return { rows: res.rows, source: 'database' };
}

async function main() {
    const redis = createRedis({ url: 'redis://localhost:6379' });
    redis.on('error', (err) => console.error('Redis error:', err.message));
    await redis.connect();

    const pg = createClient();
    await pg.connect();

    try {
        // Start clean so read 1 is a guaranteed miss
        await redis.del(KEY);

        const results = [];
        for (let i = 1; i <= READS; i++) {
            const start = process.hrtime.bigint();
            const { rows, source } = await getUsersPerCity(redis, pg);
            const ms = Number(process.hrtime.bigint() - start) / 1e6;
            results.push({ read: i, source, ms: Number(ms.toFixed(2)), cities: rows.length });
        }
        console.table(results);
    } finally {
        await redis.quit();
        await pg.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});