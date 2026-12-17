import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const databaseUrl = process.env.MIGRATION_TEST_DATABASE_URL;

test('PostgreSQL applies migrations 001-003 and enforces request-role column grants', {
  skip: !databaseUrl
}, async () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  const client = await pool.connect();
  try {
    await client.query('CREATE ROLE intenegra_staging_app NOLOGIN');
    await client.query('CREATE ROLE intenegra_app NOLOGIN');

    for (const file of [
      '001_initial_schema.sql',
      '002_support_tickets.sql',
      '003_financial_requests.sql'
    ]) {
      const sql = await readFile(new URL(`./migrations/${file}`, import.meta.url), 'utf8');
      await client.query(sql);
    }

    const versions = await client.query(
      'SELECT version FROM schema_migrations ORDER BY version'
    );
    assert.deepEqual(versions.rows.map(row => row.version), [
      '001_initial_schema',
      '002_support_tickets',
      '003_financial_requests'
    ]);

    const privileges = await client.query(`
      SELECT
        has_table_privilege('intenegra_staging_app', 'payment_requests', 'SELECT') AS payment_select,
        has_column_privilege('intenegra_staging_app', 'payment_requests', 'owner_user_id', 'INSERT') AS payment_owner_insert,
        has_column_privilege('intenegra_staging_app', 'payment_requests', 'status', 'UPDATE') AS payment_status_update,
        has_column_privilege('intenegra_staging_app', 'payment_requests', 'owner_user_id', 'UPDATE') AS payment_owner_update,
        has_column_privilege('intenegra_staging_app', 'payment_requests', 'amount_minor', 'UPDATE') AS payment_amount_update,
        has_column_privilege('intenegra_staging_app', 'withdrawal_requests', 'status', 'UPDATE') AS withdrawal_status_update,
        has_column_privilege('intenegra_staging_app', 'withdrawal_requests', 'amount_minor', 'UPDATE') AS withdrawal_amount_update,
        has_table_privilege('intenegra_staging_app', 'support_messages', 'UPDATE') AS support_message_update,
        has_table_privilege('intenegra_staging_app', 'ledger_entries', 'UPDATE') AS ledger_update,
        has_table_privilege('intenegra_staging_app', 'admin_audit_log', 'UPDATE') AS audit_update
    `);
    const p = privileges.rows[0];
    assert.equal(p.payment_select, true);
    assert.equal(p.payment_owner_insert, true);
    assert.equal(p.payment_status_update, true);
    assert.equal(p.payment_owner_update, false);
    assert.equal(p.payment_amount_update, false);
    assert.equal(p.withdrawal_status_update, true);
    assert.equal(p.withdrawal_amount_update, false);
    assert.equal(p.support_message_update, false);
    assert.equal(p.ledger_update, false);
    assert.equal(p.audit_update, false);
  } finally {
    client.release();
    await pool.end();
  }
});
