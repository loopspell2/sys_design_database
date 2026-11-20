// 08_load_testing/06_slo_check.js
// Goal: find the highest connection count that meets a latency target (SLO).
// Target: p99 latency must stay under P99_LIMIT_MS.

const autocannon = require('autocannon');

// Settings you can change
const URL = 'http://localhost:3000/user/500000';
const LEVELS = [50, 200, 400, 800]; // connection counts to try
const DURATION = 10;                // seconds per level
const P99_LIMIT_MS = 50;            // our latency target

async function main() {
    const rows = [];

    for (const connections of LEVELS) {
        console.log(`Testing with ${connections} connections for ${DURATION} s...`);
        const result = await autocannon({ url: URL, connections, duration: DURATION });

        rows.push({
            connections,
            requests_per_sec: result.requests.average,
            latency_p99_ms: result.latency.p99,
            errors: result.errors,
            timeouts: result.timeouts,
            // PASS only if p99 is under the limit AND nothing failed
            slo: result.latency.p99 < P99_LIMIT_MS && result.errors === 0 && result.timeouts === 0
                ? 'PASS'
                : 'FAIL',
        });
    }

    console.log(`\nSLO: p99 < ${P99_LIMIT_MS} ms`);
    console.table(rows);
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});