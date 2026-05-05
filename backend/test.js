const { Pool } = require('pg');
const pool = new Pool({
  host: '127.0.0.1',
  port: 5433,
  user: 'postgres',
  password: 'postgres',
  database: 'empresa'
});

pool.query('SELECT * FROM clientes', (err, res) => {
  if (err) {
    console.log('ERROR:', err.message);
  } else {
    console.log('DATOS:', res.rows);
  }
  pool.end();
});