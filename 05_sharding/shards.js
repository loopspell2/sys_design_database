const { Pool } = require('pg');

const base = { user: 'postgres', password: 'postgres', database: 'postgres', host: 'localhost' };

// One connection pool per shard
const shards = [
    new Pool({ ...base, port: 5441, max: 10 }), // shard index 0
    new Pool({ ...base, port: 5442, max: 10 }), // shard index 1
    new Pool({ ...base, port: 5443, max: 10 }), // shard index 2
];

// The routing rule: which shard owns this user_id?
function getShardIndex(userId) {
    return userId % shards.length;
}

function getShard(userId) {
    return shards[getShardIndex(userId)];
}

async function closeAll() {
    await Promise.all(shards.map((s) => s.end()));
}

module.exports = { shards, getShardIndex, getShard, closeAll };