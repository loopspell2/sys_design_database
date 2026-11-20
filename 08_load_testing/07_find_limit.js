// 08_load_testing/07_find_limit.js
// Goal: narrow down the highest connection count that keeps p99 under the limit.
// Step 8 showed PASS at 200 and FAIL at 400, so we test between them.

const autocannon = require('autocannon');

// Settings you can change (same as the SLO check, so it is comparable)
const URL = 'http://localhost:3000/user/500000';
const LEVELS = [200, 210, 220, 230, 240]; // narrowing down between 200 (PASS) and 250 (FAIL)
const DURATION = 10;           // seconds per level
const P99_LIMIT_MS = 50;       // our latency target
const WARMUP_SECONDS = 5;      // warm-up length (results are discarded)
const WARMUP_CONNECTIONS = 50; // light load, just to wake everything up

async function main() {
    const rows = [];

    // Warm-up: run a short test and ignore its result
    console.log(`Warm-up: ${WARMUP_CONNECTIONS} connections for ${WARMUP_SECONDS} s (not recorded)...`);
    await autocannon({ url: URL, connections: WARMUP_CONNECTIONS, duration: WARMUP_SECONDS });

    for (const connections of LEVELS) {
        console.log(`Testing with ${connections} connections for ${DURATION} s...`);
        const result = await autocannon({ url: URL, connections, duration: DURATION });

        rows.push({
            connections,
            requests_per_sec: result.requests.average,
            latency_p99_ms: result.latency.p99,
            errors: result.errors,
            timeouts: result.timeouts,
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