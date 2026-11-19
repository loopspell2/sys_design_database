// 07_caching/01_test_connection.js
// Goal: confirm Node.js can talk to Redis.
// We will: SET a value, GET it back, set a TTL, and watch it expire.

const { createClient } = require('redis');

async function main() {
  // Connect to the Redis container on localhost:6379
  const redis = createClient({ url: 'redis://localhost:6379' });

  // Print connection errors instead of crashing silently
  redis.on('error', (err) => console.error('Redis error:', err.message));

  await redis.connect();

  try {
    // 1) PING checks the server is alive (should reply "PONG")
    console.log('PING ->', await redis.ping());

    // 2) SET a key, then GET it back
    await redis.set('greeting', 'hello from redis');
    console.log('GET greeting ->', await redis.get('greeting'));

    // 3) SET a key with a TTL (time to live) of 2 seconds
    await redis.set('temp_key', 'I will expire', { EX: 2 });
    console.log('temp_key right now ->', await redis.get('temp_key'));
    console.log('TTL (seconds left) ->', await redis.ttl('temp_key'));

    // 4) Wait 3 seconds, then read again. Redis should have deleted it.
    await new Promise((r) => setTimeout(r, 3000));
    console.log('temp_key after 3 s ->', await redis.get('temp_key'));

    // 5) Clean up the test key
    await redis.del('greeting');
  } finally {
    // Always close the connection
    await redis.quit();
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});