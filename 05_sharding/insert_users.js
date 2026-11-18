const { shards, getShard, getShardIndex, closeAll } = require('./shards');

const TOTAL_USERS = 3000;
const CITIES = ['Indore', 'Mumbai', 'Delhi', 'Pune'];

async function main() {
    for (let id = 1; id <= TOTAL_USERS; id++) {
        const pool = getShard(id); // the routing rule picks the shard
        await pool.query(
            'INSERT INTO users (id, name, city) VALUES ($1, $2, $3)',
            [id, `user_${id}`, CITIES[id % CITIES.length]]
        );
    }
    console.log(`Inserted ${TOTAL_USERS} users\n`);

    // Count the rows on each shard
    for (let i = 0; i < shards.length; i++) {
        const res = await shards[i].query('SELECT COUNT(*) FROM users');
        console.log(`Shard ${i}: ${res.rows[0].count} rows`);
    }

    // Show where a few specific users went
    console.log('\nExamples:');
    for (const id of [1, 2, 3, 4, 100, 2999]) {
        console.log(`user_id ${id} -> shard ${getShardIndex(id)}`);
    }

    await closeAll();
}

main().catch(console.error);