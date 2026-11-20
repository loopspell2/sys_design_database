// 08_load_testing/08_cached_vs_uncached.js
// Goal: compare /stats on the uncached server (3000) and the cached
// server (3001) at several connection counts.

const autocannon = require('autocannon');

// Settings you can change
const SERVERS = [
    { name: 'uncached', url: 'http://localhost:3000/stats' },
    { name: 'cached', url: 'http://localhost:3001/stats' },
];
const LEVELS = [10, 50, 100]; // connection counts to try
const DURATION = 10;          // seconds per run

async function main() {
    // Warm-up on both servers (results discarded)
    console.log('Warm-up (not recorded)...');
    for (const s of SERVERS) {
        await autocannon({ url: s.url, connections: 5, duration: 3 });
    }

    const rows = [];
    for (const connections of LEVELS) {
        for (const s of SERVERS) {
            console.log(`Testing ${s.name} with ${connections} connections...`);
            const r = await autocannon({ url: s.url, connections, duration: DURATION });
            rows.push({
                server: s.name,
                connections,
                requests_per_sec: r.requests.average,
                latency_avg_ms: r.latency.average,
                latency_p99_ms: r.latency.p99,
                errors: r.errors,
                timeouts: r.timeouts,
            });
        }
    }
    console.table(rows);
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});