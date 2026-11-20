// 08_load_testing/server_cached.js
// Same as server.js, but /stats is cached in Redis (cache-aside + lock).
// Runs on port 3001 so it can run next to the uncached server on 3000.

const http = require('http');
const { Pool } = require('pg');
const { createClient: createRedis } = require('redis');
require('dotenv').config();

const PORT = process.env.APP_PORT_CACHED || 3001;
const POOL_SIZE = 10;
const KEY = 'stats:users_per_city';
const LOCK_KEY = 'lock:users_per_city';
const TTL_SECONDS = 60;

const pool = new Pool({
    host: process.env.PGHOST || 'localhost',
    port: process.env.PGPORT || 5432,
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'postgres',
    database: process.env.PGDATABASE || 'scaling_test',
    max: POOL_SIZE,
});

const redis = createRedis({ url: 'redis://localhost:6379' });
redis.on('error', (err) => console.error('Redis error:', err.message));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sendJson(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
}

// Cache-aside with a lock: only one request rebuilds an empty cache
async function getStats() {
    while (true) {
        const cached = await redis.get(KEY);
        if (cached !== null) return cached; // already a JSON string

        // Try to become the one request that rebuilds the cache
        const gotLock = await redis.set(LOCK_KEY, '1', { NX: true, EX: 10 });
        if (gotLock) {
            try {
                const result = await pool.query(`
          SELECT city, COUNT(*) AS users FROM users GROUP BY city ORDER BY users DESC
        `);
                const json = JSON.stringify(result.rows);
                await redis.set(KEY, json, { EX: TTL_SECONDS });
                return json;
            } finally {
                await redis.del(LOCK_KEY);
            }
        }
        // Someone else is rebuilding: wait briefly, then check the cache again
        await sleep(50);
    }
}

const server = http.createServer(async (req, res) => {
    try {
        if (req.url === '/health') {
            return sendJson(res, 200, { ok: true });
        }

        const userMatch = req.url.match(/^\/user\/(\d+)$/);
        if (userMatch) {
            const result = await pool.query('SELECT * FROM users WHERE id = $1', [userMatch[1]]);
            if (result.rows.length === 0) return sendJson(res, 404, { error: 'not found' });
            return sendJson(res, 200, result.rows[0]);
        }

        if (req.url === '/stats') {
            const json = await getStats();
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(json);
        }

        sendJson(res, 404, { error: 'unknown route' });
    } catch (err) {
        console.error('Request error:', err.message);
        sendJson(res, 500, { error: 'server error' });
    }
});

// Connect to Redis first, then start accepting requests
redis.connect().then(() => {
    server.listen(PORT, () => {
        console.log(`Cached server listening on http://localhost:${PORT} (pool size ${POOL_SIZE})`);
    });
});