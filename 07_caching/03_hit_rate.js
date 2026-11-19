// 07_caching/03_hit_rate.js
// Goal: measure cache hit rate and speedup with uneven (80/20) traffic.
// Compares: no cache vs cache-aside, using the same sequence of user ids.

const { createClient: createRedis } = require('redis');
const { createClient } = require('../db');

const TOTAL_READS = 5000;   // how many reads to simulate
const HOT_USERS = 1000;     // size of the "hot" group
const TOTAL_USERS = 1000000;
const HOT_TRAFFIC = 0.8;    // 80% of reads go to hot users
const TTL_SECONDS = 60;

// Pick a user id: 80% from hot group (1..1000), 20% from everyone else
function pickUserId() {
    if (Math.random() < HOT_TRAFFIC) {
        return 1 + Math.floor(Math.random() * HOT_USERS);
    }
    return HOT_USERS + 1 + Math.floor(Math.random() * (TOTAL_USERS - HOT_USERS));
}

// Read straight from Postgres
async function readNoCache(pg, id) {
    const res = await pg.query('SELECT * FROM users WHERE id = $1', [id]);
    return res.rows[0];
}

// Cache-aside read. Returns true if it was a cache hit.
async function readCacheAside(redis, pg, id) {
    const key = `user:${id}`;
    const cached = await redis.get(key);
    if (cached !== null) return true;

    const res = await pg.query('SELECT * FROM users WHERE id = $1', [id]);
    if (res.rows[0]) {
        await redis.set(key, JSON.stringify(res.rows[0]), { EX: TTL_SECONDS });
    }
    return false;
}

async function main() {
    const redis = createRedis({ url: 'redis://localhost:6379' });
    redis.on('error', (err) => console.error('Redis error:', err.message));
    await redis.connect();

    const pg = createClient();
    await pg.connect();

    try {
        // Generate ONE list of ids so both runs do identical work
        const ids = Array.from({ length: TOTAL_READS }, pickUserId);

        // scanIterator may return a batch (array) of keys, or a single key
        // in older versions. [].concat(...) turns both into an array.
        for await (const batch of redis.scanIterator({ MATCH: 'user:*', COUNT: 1000 })) {
            const keys = [].concat(batch);
            // DEL needs at least one key, so skip empty batches
            if (keys.length > 0) await redis.del(keys);
        }

        // --- Run 1: no cache ---
        let start = Date.now();
        for (const id of ids) await readNoCache(pg, id);
        const noCacheMs = Date.now() - start;

        // --- Run 2: cache-aside ---
        let hits = 0;
        start = Date.now();
        for (const id of ids) {
            if (await readCacheAside(redis, pg, id)) hits++;
        }
        const cacheMs = Date.now() - start;

        console.table([
            {
                mode: 'no cache',
                total_ms: noCacheMs,
                avg_ms_per_read: Number((noCacheMs / TOTAL_READS).toFixed(3)),
                hit_rate: '-',
            },
            {
                mode: 'cache-aside',
                total_ms: cacheMs,
                avg_ms_per_read: Number((cacheMs / TOTAL_READS).toFixed(3)),
                hit_rate: `${((hits / TOTAL_READS) * 100).toFixed(1)}%`,
            },
        ]);
    } finally {
        await redis.quit();
        await pg.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});