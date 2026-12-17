const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const app = require('./app');
const { pool } = require('./config/db');

const PORT = Number(process.env.PORT || 5000);

async function startServer() {
  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    console.log(`MySQL connected cleanly to database "${process.env.DB_NAME || 'village_buffalo_dairy'}".`);
  } catch (err) {
    console.error('Warning: Initial MySQL ping failed:', err.message);
    console.error('Verify DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, and DB_NAME in backend/.env.');
  }

  const server = app.listen(PORT, () => {
    console.log(`Smart Village Buffalo Milk Dairy API running on http://localhost:${PORT}`);
  });

  const gracefulShutdown = async () => {
    console.log('Shutting down gracefully...');
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', gracefulShutdown);
  process.on('SIGTERM', gracefulShutdown);
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
