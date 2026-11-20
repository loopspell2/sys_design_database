// 08_load_testing/server.js
// A small HTTP server used as the TARGET for load tests.
// Endpoints:
//   GET /health      -> no database work
//   GET /user/:id    -> fast indexed lookup
//   GET /stats       -> heavy GROUP BY over 1M rows

const http = require('http');
const { Pool } = require('pg');
require('dotenv').config();

const PORT = process.env.APP_PORT || 3000;
const POOL_SIZE = 10; // max database connections this app can use

// One shared pool for the whole app (same idea as Topic 3)
const pool = new Pool({
    host: process.env.PGHOST || 'localhost',
    port: process.env.PGPORT || 5432,
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD || 'postgres',
    database: process.env.PGDATABASE || 'scaling_test',
    max: POOL_SIZE,
});

// Send a JSON response with a status code
function sendJson(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
    try {
        // Health check: no database
        if (req.url === '/health') {
            return sendJson(res, 200, { ok: true });
        }

        // Single user lookup, e.g. /user/500000
        const userMatch = req.url.match(/^\/user\/(\d+)$/);
        if (userMatch) {
            const result = await pool.query('SELECT * FROM users WHERE id = $1', [userMatch[1]]);
            if (result.rows.length === 0) return sendJson(res, 404, { error: 'not found' });
            return sendJson(res, 200, result.rows[0]);
        }

        // Heavy aggregation
        if (req.url === '/stats') {
            const result = await pool.query(`
        SELECT city, COUNT(*) AS users FROM users GROUP BY city ORDER BY users DESC
      `);
            return sendJson(res, 200, result.rows);
        }

        sendJson(res, 404, { error: 'unknown route' });
    } catch (err) {
        // Never crash the server on a query error
        console.error('Request error:', err.message);
        sendJson(res, 500, { error: 'server error' });
    }
});

server.listen(PORT, () => {
    console.log(`Server listening on http://localhost:${PORT} (pool size ${POOL_SIZE})`);
});