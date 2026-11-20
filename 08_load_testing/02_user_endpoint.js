// 08_load_testing/02_user_endpoint.js
// Goal: measure /user/:id (one indexed Postgres lookup per request)
// and compare it with the /health baseline.

const autocannon = require('autocannon');

// Settings you can change
const URL = 'http://localhost:3000/user/500000';
const CONNECTIONS = 10; // same as the baseline, so the comparison is fair
const DURATION = 10;    // test length in seconds

async function main() {
    console.log(`Testing ${URL} with ${CONNECTIONS} connections for ${DURATION} s...`);

    const result = await autocannon({
        url: URL,
        connections: CONNECTIONS,
        duration: DURATION,
    });

    console.table([
        {
            endpoint: '/user/500000',
            connections: CONNECTIONS,
            requests_per_sec: result.requests.average,
            latency_avg_ms: result.latency.average,
            latency_p99_ms: result.latency.p99,
            total_requests: result.requests.total,
            errors: result.errors,
            non_2xx: result.non2xx,
        },
    ]);
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});