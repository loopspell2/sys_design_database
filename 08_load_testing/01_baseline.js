// 08_load_testing/01_baseline.js
// Goal: measure the baseline speed of the server using /health
// (no database). We run autocannon from code, so the settings
// are saved in the project and easy to change.

const autocannon = require('autocannon');

// Settings you can change
const URL = 'http://localhost:3000/health';
const CONNECTIONS = 10; // how many clients send requests at the same time
const DURATION = 10;    // test length in seconds

async function main() {
    console.log(`Testing ${URL} with ${CONNECTIONS} connections for ${DURATION} s...`);

    // Run the load test and wait for the result
    const result = await autocannon({
        url: URL,
        connections: CONNECTIONS,
        duration: DURATION,
    });

    // Show the numbers that matter
    console.table([
        {
            endpoint: '/health',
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