// LIMITATION: Relies on lsn_router.js whose userId -> LSN state is in-memory;
// multiple app instances will not share write LSNs without a shared store like Redis.

const db = require('./lsn_router');

function describeLastRead(before, after) {
    if (after.reads_to_primary_lsn_behind > before.reads_to_primary_lsn_behind) {
        return 'PRIMARY (replica replay LSN was behind write LSN)';
    }
    if (after.reads_to_primary_fallback > before.reads_to_primary_fallback) {
        return 'PRIMARY (fallback because replica check/read failed)';
    }
    if (after.reads_to_replica > before.reads_to_replica) {
        return 'REPLICA (either no pending LSN or replica already caught up)';
    }
    return 'UNKNOWN';
}

function snapshotStats(s) {
    return {
        reads_to_replica: s.reads_to_replica,
        reads_to_primary_lsn_behind: s.reads_to_primary_lsn_behind,
        reads_to_primary_fallback: s.reads_to_primary_fallback,
    };
}

async function main() {
    const userId = 'user_101';
    const rowId = 9501;

    await db.primaryPool.query('CREATE TABLE IF NOT EXISTS test_rep (id INT, note TEXT)');
    await db.primaryPool.query('DELETE FROM test_rep WHERE id = $1', [rowId]);

    // 1. Write on primary and record pg_current_wal_lsn() for userId
    await db.write(userId, 'INSERT INTO test_rep VALUES ($1, $2)', [rowId, 'lsn demo write']);
    console.log(`Write done for ${userId}. Saved LSN:`, db.getUserLsn(userId));

    // 2. Immediate read right after write
    const before1 = snapshotStats(db.stats);
    const immediate = await db.read(userId, 'SELECT * FROM test_rep WHERE id = $1', [rowId]);
    const after1 = snapshotStats(db.stats);
    console.log('Immediate read ->', describeLastRead(before1, after1));
    console.log('  rows:', immediate.rows);

    // 3. Wait a bit so replica catches up, then read again
    await new Promise((r) => setTimeout(r, 100));
    const before2 = snapshotStats(db.stats);
    const later = await db.read(userId, 'SELECT * FROM test_rep WHERE id = $1', [rowId]);
    const after2 = snapshotStats(db.stats);
    console.log('Read after 100ms ->', describeLastRead(before2, after2));
    console.log('  rows:', later.rows);

    // 4. Print final stats including average LSN check time
    console.log('\nFinal stats:', db.stats);
    console.log(`Average LSN check time: ${db.stats.lsn_check_ms.avg} ms`);

    await db.close();
}

main().catch(async (err) => {
    console.error(err);
    await db.close();
    process.exit(1);
});
