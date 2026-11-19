// 07_caching/02_cache_aside.js
// Goal: show the cache-aside pattern.
// Read order: Redis first -> on a miss, Postgres -> store result in Redis.

const { createClient: createRedis } = require('redis');
const { createClient } = require('../db');

const TTL_SECONDS = 60;   // how long a cached user stays valid
const USER_ID = 500000;   // the user we will read repeatedly

// Returns { user, source } where source is 'cache' or 'database'
async function getUser(redis, pg, id) {
    const key = `user:${id}`;

    // 1) Try the cache first
    const cached = await redis.get(key);
    if (cached !== null) {
        return { user: JSON.parse(cached), source: 'cache' };
    }

    // 2) Cache miss: read from Postgres
    const res = await pg.query('SELECT * FROM users WHERE id = $1', [id]);
    const user = res.rows[0];

    // 3) Save in Redis for next time (only if the user exists)
    if (user) {
        await redis.set(key, JSON.stringify(user), { EX: TTL_SECONDS });
    }
    return { user, source: 'database' };
}

async function main() {
    const redis = createRedis({ url: 'redis://localhost:6379' });
    redis.on('error', (err) => console.error('Redis error:', err.message));
    await redis.connect();

    const pg = createClient();
    await pg.connect();

    try {
        // Start clean so the first read is a guaranteed miss
        await redis.del(`user:${USER_ID}`);

        const results = [];
        for (let i = 1; i <= 5; i++) {
            const start = process.hrtime.bigint();
            const { user, source } = await getUser(redis, pg, USER_ID);
            const ms = Number(process.hrtime.bigint() - start) / 1e6;
            results.push({ read: i, source, ms: Number(ms.toFixed(3)), name: user && user.name });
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