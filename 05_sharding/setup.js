const { shards, closeAll } = require('./shards');

async function main() {
    for (let i = 0; i < shards.length; i++) {
        await shards[i].query('DROP TABLE IF EXISTS users');
        await shards[i].query(`
      CREATE TABLE users (
        id INT PRIMARY KEY,
        name TEXT,
        city TEXT
      )
    `);
        console.log(`Shard ${i}: users table created`);
    }
    await closeAll();
}

main().catch(console.error);