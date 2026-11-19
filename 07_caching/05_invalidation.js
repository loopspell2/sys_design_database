// 07_caching/05_invalidation.js
// Goal: show stale cache data, then fix it by deleting the cache key on write.
// The script changes one user's city and restores it at the end.

const { createClient: createRedis } = require('redis');
const { createClient } = require('../db');

const USER_ID = 500000;
const KEY = `user:${USER_ID}`;
const TTL_SECONDS = 60;

// Cache-aside read (same pattern as before). Returns the user's city and source.
async function readCity(redis, pg) {
    const cached = await redis.get(KEY);
    if (cached !== null) {
        return { city: JSON.parse(cached).city, source: 'cache' };
    }
    const res = await pg.query('SELECT * FROM users WHERE id = $1', [USER_ID]);
    await redis.set(KEY, JSON.stringify(res.rows[0]), { EX: TTL_SECONDS });
    return { city: res.rows[0].city, source: 'database' };
}

// Update the city in Postgres only (the cache is NOT touched)
async function updateCityOnly(pg, city) {
    await pg.query('UPDATE users SET city = $1 WHERE id = $2', [city, USER_ID]);
}

// Update the city in Postgres AND delete the cache key (invalidation)
async function updateCityAndInvalidate(redis, pg, city) {
    await pg.query('UPDATE users SET city = $1 WHERE id = $2', [city, USER_ID]);
    await redis.del(KEY);
}

async function main() {
    const redis = createRedis({ url: 'redis://localhost:6379' });
    redis.on('error', (err) => console.error('Redis error:', err.message));
    await redis.connect();

    const pg = createClient();
    await pg.connect();

    // Remember the original city so we can restore it at the end
    const original = (await pg.query('SELECT city FROM users WHERE id = $1', [USER_ID])).rows[0].city;

    try {
        await redis.del(KEY); // start clean

        console.log(`Original city in Postgres: ${original}\n`);

        // --- Part 1: stale data ---
        console.log('--- Part 1: update WITHOUT invalidation ---');
        console.log('1) first read:        ', await readCity(redis, pg));
        await updateCityOnly(pg, 'Atlantis');
        console.log('2) after DB update:   ', await readCity(redis, pg), '<- stale?');

        // --- Part 2: invalidation on write ---
        console.log('\n--- Part 2: update WITH invalidation ---');
        await updateCityAndInvalidate(redis, pg, 'Narnia');
        console.log('3) after update+del:  ', await readCity(redis, pg), '<- fresh?');
        console.log('4) read again:        ', await readCity(redis, pg), '<- cached again');
    } finally {
        // Restore original data and clear the test key
        await pg.query('UPDATE users SET city = $1 WHERE id = $2', [original, USER_ID]);
        await redis.del(KEY);
        console.log(`\nRestored city to: ${original}`);
        await redis.quit();
        await pg.end();
    }
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});