require('dotenv').config();
const { Pool } = require('pg');

const REQUESTS = 1000;

const config = {
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT),
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
};

async function testPoolSize(size) {
    const pool = new Pool({ ...config, max: size });

    // Warm up so connection setup is not part of the measurement
    await Promise.all(
        Array.from({ length: size }, () => pool.query('SELECT 1'))
    );

    const start = process.hrtime.bigint();
    await Promise.all(
        Array.from({ length: REQUESTS }, () => pool.query('SELECT pg_sleep(0.01)'))
    );
    const sec = Number(process.hrtime.bigint() - start) / 1e9;

    await pool.end();
    console.log(
        `Pool size ${String(size).padStart(3)}: ${sec.toFixed(2)} s -> ${Math.round(REQUESTS / sec)} queries/sec`
    );
}

async function main() {
    for (const size of [1, 5, 10, 20, 50]) {
        await testPoolSize(size);
    }
}

main().catch(console.error);