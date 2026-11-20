// 08_load_testing/05_ramp_connections.js
// Goal: raise the number of concurrent connections step by step
// and watch throughput and latency on /user/:id (pool size is 10).

const autocannon = require('autocannon');

// Settings you can change
const URL = 'http://localhost:3000/user/500000'; // uncached server
const LEVELS = [10, 50, 100, 200];               // connection counts to try
const DURATION = 10;                             // seconds per level

async function main() {
    const rows = [];

    for (const connections of LEVELS) {
        console.log(`Testing with ${connections} connections for ${DURATION} s...`);
        const result = await autocannon({ url: URL, connections, duration: DURATION });

        rows.push({
            connections,
            requests_per_sec: result.requests.average,
            latency_avg_ms: result.latency.average,
            latency_p99_ms: result.latency.p99,
            errors: result.errors,
            non_2xx: result.non2xx,
            timeouts: result.timeouts,
        });
    }

    console.table(rows);
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});