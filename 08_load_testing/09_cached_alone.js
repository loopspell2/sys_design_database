// 08_load_testing/09_cached_alone.js
// Goal: check if the cached-server collapse at 100 connections (609 req/s)
// was caused by leftover load from the uncached test.
// We wait, warm up, then test ONLY the cached server, twice.

const autocannon = require('autocannon');

// Settings you can change
const URL = 'http://localhost:3001/stats';
const CONNECTIONS = 100;
const DURATION = 10;      // seconds per run
const RUNS = 2;           // repeat to see if results agree
const WAIT_SECONDS = 30;  // pause so leftover work can finish

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
    // 1) Pause: let any leftover queries on the machine finish
    console.log(`Waiting ${WAIT_SECONDS} s for the machine to settle...`);
    await sleep(WAIT_SECONDS * 1000);

    // 2) Warm-up: light load, result ignored (also fills the cache)
    console.log('Warm-up (not recorded)...');
    await autocannon({ url: URL, connections: 5, duration: 3 });

    // 3) Real runs
    const rows = [];
    for (let run = 1; run <= RUNS; run++) {
        console.log(`Run ${run}: ${CONNECTIONS} connections for ${DURATION} s...`);
        const r = await autocannon({ url: URL, connections: CONNECTIONS, duration: DURATION });
        rows.push({
            run,
            connections: CONNECTIONS,
            requests_per_sec: r.requests.average,
            latency_avg_ms: r.latency.average,
            latency_p99_ms: r.latency.p99,
            errors: r.errors,
            timeouts: r.timeouts,
        });
    }
    console.table(rows);
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});