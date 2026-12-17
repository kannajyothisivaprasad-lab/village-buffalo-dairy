/**
 * Runs the full E2E suite against a fresh temporary MySQL database
 * (village_buffalo_dairy_e2e_fresh) so fresh-database registration -> lock -> login -> dashboard
 * is tested end-to-end without disturbing any existing records in village_buffalo_dairy.
 */
process.env.DB_NAME = 'village_buffalo_dairy_e2e_fresh';

const { createAdminConnection, dbConfig } = require('../config/db');
const { runMigrations } = require('../migrations/migrate');

async function main() {
  const admin = await createAdminConnection();
  try {
    await admin.query(`DROP DATABASE IF EXISTS \`${dbConfig.database}\``);
  } finally {
    await admin.end();
  }

  await runMigrations();

  const { runE2E } = require('./e2e.test');
  await runE2E();
}

main()
  .catch((err) => {
    console.error('Fresh E2E run failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      const admin = await createAdminConnection();
      await admin.query(`DROP DATABASE IF EXISTS \`${dbConfig.database}\``);
      await admin.end();
      console.log(`Cleaned up temporary test database "${dbConfig.database}".`);
    } catch (cleanupErr) {
      console.error('Cleanup error:', cleanupErr.message);
    }
  });
