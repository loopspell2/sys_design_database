// 08_load_testing/04_stats_cached.js
// Goal: measure /stats on the CACHED server (port 3001) and compare
// with the uncached result from Step 4 (10.87 req/s, 907 ms avg).

const autocannon = require('autocannon');

// Settings you can change (same as the uncached test, so it is fair)
const URL = 'http://localhost:3001/stats';
const CONNECTIONS = 10;
const DURATION = 15;

async function main() {
    console.log(`Testing ${URL} with ${CONNECTIONS} connections for ${DURATION} s...`);

    const result = await autocannon({
        url: URL,
        connections: CONNECTIONS,
        duration: DURATION,
    });

    console.table([
        {
            endpoint: '/stats (cached)',
            connections: CONNECTIONS,
            requests_per_sec: result.requests.average,
            latency_avg_ms: result.latency.average,
            latency_p99_ms: result.latency.p99,
            total_requests: result.requests.total,
            errors: result.errors,
            non_2xx: result.non2xx,
            timeouts: result.timeouts,
        },
    ]);
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});