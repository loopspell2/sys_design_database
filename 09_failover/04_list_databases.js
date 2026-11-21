// 09_failover/04_list_databases.js
// Goal: find which database on the new primary holds our data.
// Read-only. Does not change anything.

const { Client } = require('pg');

const PORT = 5434; // the promoted replica

// Open a connection to a specific database on the new primary
async function connect(dbName) {
    const client = new Client({
        host: 'localhost', port: PORT, user: 'postgres',
        password: 'postgres', database: dbName, connectionTimeoutMillis: 3000,
    });
    await client.connect();
    return client;
}

async function main() {
    // 1) List all non-template databases
    const admin = await connect('postgres');
    const dbs = await admin.query(
        'SELECT datname FROM pg_database WHERE NOT datistemplate ORDER BY datname'
    );
    await admin.end();

    // 2) For each database, check for a users table and count its rows
    const rows = [];
    for (const { datname } of dbs.rows) {
        const client = await connect(datname);
        try {
            const has = await client.query("SELECT to_regclass('public.users') AS t");
            let userRows = '-';
            if (has.rows[0].t) {
                const count = await client.query('SELECT COUNT(*) AS n FROM users');
                userRows = count.rows[0].n;
            }
            rows.push({ database: datname, has_users_table: Boolean(has.rows[0].t), users_rows: userRows });
        } finally {
            await client.end();
        }
    }
    console.table(rows);
}

main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
});