const fs = require('fs');
const path = require('path');
const { createAdminConnection, dbConfig } = require('../config/db');

async function runMigrations() {
  const schemaPath = path.resolve(__dirname, '..', '..', 'database', 'schema.sql');
  if (!fs.existsSync(schemaPath)) {
    throw new Error(`Schema file not found at ${schemaPath}`);
  }

  let sql = fs.readFileSync(schemaPath, 'utf8');
  // Replace default DB name dynamically if DB_NAME env var differs
  if (dbConfig.database && dbConfig.database !== 'village_buffalo_dairy') {
    sql = sql.replace(/`village_buffalo_dairy`/g, `\`${dbConfig.database}\``);
  }

  const connection = await createAdminConnection();
  try {
    console.log(`Connecting to MySQL at ${dbConfig.host}:${dbConfig.port}...`);
    await connection.query(sql);

    // Safe non-destructive migration: add single-manager uniqueness constraint on existing DBs
    const [idxRows] = await connection.query(
      `SELECT INDEX_NAME
       FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND INDEX_NAME = 'uq_users_single_manager'`,
      [dbConfig.database]
    );

    if (idxRows.length === 0) {
      const [[countRow]] = await connection.query(
        `SELECT COUNT(*) AS count FROM \`${dbConfig.database}\`.users`
      );
      if (Number(countRow.count) <= 1) {
        await connection.query(
          `ALTER TABLE \`${dbConfig.database}\`.users ADD UNIQUE KEY \`uq_users_single_manager\` (\`role\`)`
        );
        console.log('Added uq_users_single_manager unique constraint on users(role).');
      } else {
        console.warn('Skipped uq_users_single_manager because multiple users already exist.');
      }
    }

    console.log(`Migration completed successfully for database "${dbConfig.database}".`);
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err.message);
      process.exit(1);
    });
}

module.exports = { runMigrations };
