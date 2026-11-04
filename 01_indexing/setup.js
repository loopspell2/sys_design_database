const { createClient } = require('../db');

async function main() {
    // Connect to the default "postgres" database first, to create our test database
    const admin = createClient('postgres');
    await admin.connect();

    const exists = await admin.query(
        "SELECT 1 FROM pg_database WHERE datname = 'scaling_test'"
    );
    if (exists.rowCount === 0) {
        await admin.query('CREATE DATABASE scaling_test');
        console.log('Database scaling_test created');
    } else {
        console.log('Database scaling_test already exists');
    }
    await admin.end();

    // Now connect to scaling_test and set up the table
    const client = createClient();
    await client.connect();

    await client.query('DROP TABLE IF EXISTS users');
    await client.query(`
    CREATE TABLE users (
      id SERIAL PRIMARY KEY,
      name TEXT,
      email TEXT,
      age INT,
      city TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
    console.log('Table users created');

    console.log('Inserting 1,000,000 rows (10 to 30 seconds)...');
    await client.query(`
    INSERT INTO users (name, email, age, city)
    SELECT
      'user_' || i,
      'user_' || i || '@example.com',
      (random() * 60 + 18)::int,
      (ARRAY['Indore','Mumbai','Delhi','Pune','Bangalore','Chennai','Kolkata','Hyderabad'])[floor(random() * 8 + 1)::int]
    FROM generate_series(1, 1000000) AS i
  `);

    const count = await client.query('SELECT COUNT(*) FROM users');
    console.log(`Done. Total rows: ${count.rows[0].count}`);

    await client.end();
}

main().catch(console.error);