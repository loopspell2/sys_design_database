// 08_load_testing/03_stats_endpoint.js
// Goal: measure /stats (heavy GROUP BY over 1M rows per request).
// Shows what happens when every request does expensive database work.

const autocannon = require('autocannon');

// Settings you can change
const URL = 'http://localhost:3000/stats';
const CONNECTIONS = 10; // same as the earlier tests, so the comparison is fair
const DURATION = 15;    // a bit longer, because each request is slow

async function main() {
    console.log(`Testing ${URL} with ${CONNECTIONS} connections for ${DURATION} s...`);

    const result = await autocannon({
        url: URL,
        connections: CONNECTIONS,
        duration: DURATION,
    });

    console.table([
        {
            endpoint: '/stats',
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