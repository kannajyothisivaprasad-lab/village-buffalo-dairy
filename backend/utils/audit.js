const { pool } = require('../config/db');

async function logAudit(
  { dairyId = null, userId = null, action, entityType, entityId = null, summary, details = null, ipAddress = null },
  conn = null
) {
  const executor = conn || pool;
  try {
    await executor.execute(
      `INSERT INTO audit_logs (
        dairy_id, user_id, action, entity_type, entity_id, summary, details_json, ip_address
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        dairyId,
        userId,
        action,
        entityType,
        entityId,
        String(summary || '').slice(0, 255),
        details ? JSON.stringify(details) : null,
        ipAddress ? String(ipAddress).slice(0, 64) : null,
      ]
    );
  } catch (err) {
    console.error('Failed to write audit log:', err.message);
  }
}

module.exports = { logAudit };
