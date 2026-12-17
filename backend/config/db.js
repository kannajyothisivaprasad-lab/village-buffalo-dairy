const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const dbHost = process.env.DB_HOST || '127.0.0.1';
const isLocalDb = ['localhost', '127.0.0.1', '::1'].includes(dbHost.toLowerCase());
const allowPublicKeyRetrieval =
  process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== undefined
    ? process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true'
    : isLocalDb;

const dbConfig = {
  host: dbHost,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'village_buffalo_dairy',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 15),
  queueLimit: 0,
  decimalNumbers: true,
  dateStrings: true,
  charset: 'utf8mb4',
  allowPublicKeyRetrieval,
  ssl: {
  rejectUnauthorized: true,
},
};

const pool = mysql.createPool(dbConfig);

/**
 * Execute a parameterized query against the pool.
 */
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/**
 * Run a callback inside an ACID MySQL transaction with automatic rollback on error.
 */
async function withTransaction(callback) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error('Transaction rollback error:', rollbackError.message);
    }
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Create a standalone connection without database selected (used for migrations).
 */
async function createAdminConnection() {
  return mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    multipleStatements: true,
    dateStrings: true,
    charset: 'utf8mb4',
    allowPublicKeyRetrieval: dbConfig.allowPublicKeyRetrieval,
  });
}

module.exports = {
  pool,
  dbConfig,
  query,
  withTransaction,
  createAdminConnection,
};
