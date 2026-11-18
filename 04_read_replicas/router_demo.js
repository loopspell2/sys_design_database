const db = require('./db_router');

async function main() {
    // 1. Write: goes to primary
    await db.write('INSERT INTO test_rep VALUES ($1, $2)', [9001, 'router demo']);

    // 2. Fresh read right after the write: goes to primary, so we always see our row
    const fresh = await db.read('SELECT * FROM test_rep WHERE id = $1', [9001], { fresh: true });
    console.log('Fresh read (primary) found rows:', fresh.rowCount);

    // 3. Normal read: goes to replica
    const normal = await db.read('SELECT COUNT(*) FROM test_rep');
    console.log('Normal read (replica) total rows:', normal.rows[0].count);

    // 4. Show where the queries went
    console.log('Queries sent ->', db.stats);

    await db.close();
}

main().catch(console.error);