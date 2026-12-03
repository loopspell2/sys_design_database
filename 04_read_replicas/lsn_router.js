// LIMITATION: User LSN state (`userLsnMap`) is stored in-memory in this Node.js process.
// If you run multiple app instances behind a load balancer, a write on instance A
// will not be visible to a read on instance B. For multi-instance deployments,
// store `userId -> lsn` in a shared store such as Redis.

const { Pool } = require('pg');
const { performance } = require('perf_hooks');

// db_router.js does not export primaryPool/replicaPool and is left untouched,
// so we create pools with the same connection configuration here.
const base = { user: 'postgres', password: 'postgres', database: 'postgres', host: 'localhost' };

const primaryPool = new Pool({ ...base, port: 5433, max: 10 });
const replicaPool = new Pool({
    ...base,
    port: 5434,
    max: 10,
    connectionTimeoutMillis: 1000, // give up quickly if the replica is down
});

replicaPool.on('error', (err) => console.log('Replica pool error:', err.message));

// In-memory map: userId -> last write WAL LSN on primary
const userLsnMap = new Map();

const stats = {
    reads_to_replica: 0,
    reads_to_primary_lsn_behind: 0,
    reads_to_primary_fallback: 0,
    lsn_check_ms: {
        total: 0,
        count: 0,
        avg: 0,
    },
};

function recordLsnCheckMs(elapsedMs) {
    stats.lsn_check_ms.total = Number((stats.lsn_check_ms.total + elapsedMs).toFixed(3));
    stats.lsn_check_ms.count += 1;
    stats.lsn_check_ms.avg = Number((stats.lsn_check_ms.total / stats.lsn_check_ms.count).toFixed(3));
}

// Run a write on the primary, then capture and store the primary's current WAL LSN for userId
async function write(userId, sql, params) {
    const result = await primaryPool.query(sql, params);
    const lsnRes = await primaryPool.query('SELECT pg_current_wal_lsn() AS lsn');
    const lsn = lsnRes.rows[0].lsn;
    userLsnMap.set(userId, lsn);
    return result;
}

// Route a read based on whether the replica has replayed up to userId's last write LSN
async function read(userId, sql, params) {
    const savedLsn = userLsnMap.get(userId);

    // No pending write LSN for this user -> read directly from replica
    if (!savedLsn) {
        try {
            const result = await replicaPool.query(sql, params);
            stats.reads_to_replica++;
            return result;
        } catch (err) {
            console.log('Replica read failed, falling back to primary:', err.code || err.message);
            stats.reads_to_primary_fallback++;
            return primaryPool.query(sql, params);
        }
    }

    // Compare replica replay LSN with saved write LSN inside PostgreSQL
    const checkStart = performance.now();
    let caughtUp = false;
    try {
        const checkRes = await replicaPool.query(
            'SELECT pg_wal_lsn_diff(pg_last_wal_replay_lsn(), $1) >= 0 AS caught_up',
            [savedLsn]
        );
        recordLsnCheckMs(performance.now() - checkStart);
        caughtUp = Boolean(checkRes.rows[0].caught_up);
    } catch (err) {
        recordLsnCheckMs(performance.now() - checkStart);
        console.log('Replica LSN check failed, falling back to primary:', err.code || err.message);
        stats.reads_to_primary_fallback++;
        return primaryPool.query(sql, params);
    }

    if (caughtUp) {
        // Replica has replayed the write; clear saved LSN and read from replica
        userLsnMap.delete(userId);
        try {
            const result = await replicaPool.query(sql, params);
            stats.reads_to_replica++;
            return result;
        } catch (err) {
            console.log('Replica read failed, falling back to primary:', err.code || err.message);
            stats.reads_to_primary_fallback++;
            return primaryPool.query(sql, params);
        }
    }

    // Replica is still behind saved LSN -> route to primary for fresh data
    stats.reads_to_primary_lsn_behind++;
    return primaryPool.query(sql, params);
}

function getUserLsn(userId) {
    return userLsnMap.get(userId);
}

async function close() {
    await primaryPool.end();
    await replicaPool.end();
}

module.exports = {
    write,
    read,
    close,
    stats,
    getUserLsn,
    primaryPool,
    replicaPool,
};
