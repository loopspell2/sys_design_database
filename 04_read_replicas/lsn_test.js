// LIMITATION: Tests lsn_router.js whose userId -> LSN state is in-memory;
// multiple app instances will not share write LSNs without a shared store like Redis.

const assert = require('node:assert/strict');
const { execSync } = require('node:child_process');
const db = require('./lsn_router');

async function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
}

async function testLagRoutesToPrimaryThenReplica() {
    const userId = 'test_user_lag';
    const rowId = 9601;

    await db.primaryPool.query('CREATE TABLE IF NOT EXISTS test_rep (id INT, note TEXT)');
    await db.primaryPool.query('DELETE FROM test_rep WHERE id = $1', [rowId]);

    // Wait briefly so the DELETE is replayed before pausing
    await sleep(100);

    try {
        // Pause WAL replay on replica to force replication lag
        await db.replicaPool.query('SELECT pg_wal_replay_pause()');

        await db.write(userId, 'INSERT INTO test_rep VALUES ($1, $2)', [rowId, 'fresh during lag']);
        assert.ok(db.getUserLsn(userId), 'Expected write() to store user LSN');

        const behindBefore = db.stats.reads_to_primary_lsn_behind;
        const res = await db.read(userId, 'SELECT * FROM test_rep WHERE id = $1', [rowId]);

        assert.equal(
            db.stats.reads_to_primary_lsn_behind,
            behindBefore + 1,
            'Expected read during lag to route to primary'
        );
        assert.equal(res.rowCount, 1, 'Expected fresh row from primary');
        assert.equal(res.rows[0].note, 'fresh during lag');
        assert.ok(db.getUserLsn(userId), 'Expected user LSN to remain until replica catches up');
        console.log('PASS: Lagging replica routed read to primary and returned fresh data');
    } finally {
        await db.replicaPool.query('SELECT pg_wal_replay_resume()');
    }

    // Wait for replica to replay the paused WAL and verify next read goes to replica
    await sleep(200);
    const replicaBefore = db.stats.reads_to_replica;
    const resAfter = await db.read(userId, 'SELECT * FROM test_rep WHERE id = $1', [rowId]);

    assert.equal(
        db.stats.reads_to_replica,
        replicaBefore + 1,
        'Expected read after replay resume to route to replica'
    );
    assert.equal(resAfter.rowCount, 1);
    assert.equal(db.getUserLsn(userId), undefined, 'Expected saved LSN to be cleared after catch-up');
    console.log('PASS: Caught-up replica served read and cleared saved LSN');
}

async function testReplicaDownFallback() {
    const userId = 'test_user_fallback';
    const rowId = 9602;

    await db.write(userId, 'INSERT INTO test_rep VALUES ($1, $2)', [rowId, 'fallback test']);

    let stopped = false;
    try {
        execSync('docker stop pg_replica', { stdio: 'pipe' });
        stopped = true;

        const fallbackBefore = db.stats.reads_to_primary_fallback;
        const res = await db.read(userId, 'SELECT * FROM test_rep WHERE id = $1', [rowId]);

        assert.equal(
            db.stats.reads_to_primary_fallback,
            fallbackBefore + 1,
            'Expected fallback counter to increment when replica is down'
        );
        assert.equal(res.rowCount, 1);
        assert.equal(res.rows[0].note, 'fallback test');
        console.log('PASS: Replica down triggered fallback to primary');
    } finally {
        if (stopped) {
            execSync('docker start pg_replica', { stdio: 'pipe' });
            await sleep(2000);
        }
    }
}

async function main() {
    try {
        await testLagRoutesToPrimaryThenReplica();
        await testReplicaDownFallback();
        console.log('\nAll tests passed! Final stats:', db.stats);
    } finally {
        await db.close();
    }
}

main().catch((err) => {
    console.error('TEST FAILED:', err);
    process.exit(1);
});
