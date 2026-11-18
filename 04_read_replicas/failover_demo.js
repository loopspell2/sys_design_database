const db = require('./db_router');

async function normalRead(label) {
    const start = Date.now();
    const res = await db.read('SELECT COUNT(*) FROM test_rep');
    console.log(`${label}: count = ${res.rows[0].count} (${Date.now() - start} ms)`);
}

async function main() {
    // Read 1 -> replica is running
    await normalRead('Read 1 (replica up)  ');

    console.log('\n>>> Now stop the replica in another PowerShell window:');
    console.log('>>> docker stop pg_replica');
    console.log('>>> Waiting 20 seconds...\n');
    await new Promise((r) => setTimeout(r, 20000));

    // Read 2 -> replica is down
    await normalRead('Read 2 (replica down)');
    await normalRead('Read 3 (replica down)');

    console.log('\nQueries sent ->', db.stats);
    await db.close();
}

main().catch(console.error);