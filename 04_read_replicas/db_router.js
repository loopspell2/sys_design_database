const { Pool } = require('pg');

const base = { user: 'postgres', password: 'postgres', database: 'postgres', host: 'localhost' };

// Two connection pools: one per server
const primaryPool = new Pool({ ...base, port: 5433, max: 10 });
const replicaPool = new Pool({
    ...base,
    port: 5434,
    max: 10,
    connectionTimeoutMillis: 1000, // give up quickly if the replica is down
});

// Without this, an error on an idle replica connection could crash Node.js
replicaPool.on('error', (err) => console.log('Replica pool error:', err.message));

// Count where each query went
const stats = { primary: 0, replica: 0, fallback: 0 };

// Use this for INSERT / UPDATE / DELETE
async function write(sql, params) {
    stats.primary++;
    return primaryPool.query(sql, params);
}

// Use this for SELECT
// Normal read -> replica. Fresh read -> primary.
// If the replica fails -> fall back to the primary.
async function read(sql, params, options = {}) {
    if (options.fresh) {
        stats.primary++;
        return primaryPool.query(sql, params);
    }

    try {
        const result = await replicaPool.query(sql, params);
        stats.replica++;
        return result;
    } catch (err) {
        // Replica failed, so use the primary instead
        console.log('Replica failed, falling back to primary:', err.code || err.message);
        stats.fallback++;
        return primaryPool.query(sql, params);
    }
}

async function close() {
    await primaryPool.end();
    await replicaPool.end();
}

module.exports = { write, read, close, stats };