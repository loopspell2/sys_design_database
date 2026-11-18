const { shards, getShard, getShardIndex, closeAll } = require('./shards');

// Query 1: we know the shard key, so ask ONE shard
async function getUserById(id) {
  const res = await getShard(id).query('SELECT * FROM users WHERE id = $1', [id]);
  return res.rows[0];
}

// Query 2: no shard key, so ask ALL shards and merge the results
async function countUsersByCity() {
  const results = await Promise.all(
    shards.map((s) => s.query('SELECT city, COUNT(*) AS n FROM users GROUP BY city'))
  );

  const totals = {};
  for (const res of results) {
    for (const row of res.rows) {
      totals[row.city] = (totals[row.city] || 0) + Number(row.n);
    }
  }
  return totals;
}

async function main() {
  // Query 1
  const user = await getUserById(100);
  console.log(`User 100 lives on shard ${getShardIndex(100)}:`, user);

  // Query 2
  console.log('\nUsers per city (merged from all 3 shards):');
  console.table(await countUsersByCity());

  await closeAll();
}

main().catch(console.error);