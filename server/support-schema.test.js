import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('./migrations/002_support_tickets.sql', import.meta.url), 'utf8');
const server = await readFile(new URL('./index.js', import.meta.url), 'utf8');

test('support schema restricts ticket states and categories', () => {
  for (const value of ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed']) {
    assert.ok(migration.includes(`'${value}'`), `missing status ${value}`);
  }
  for (const value of ['account', 'payments', 'cards', 'crypto', 'security', 'other']) {
    assert.ok(migration.includes(`'${value}'`), `missing category ${value}`);
  }
});

test('customer messages must belong to the ticket owner', () => {
  assert.match(migration, /UNIQUE\s*\(id,\s*user_id\)/i);
  assert.match(migration, /FOREIGN KEY\s*\(ticket_id,\s*sender_user_id\)\s*REFERENCES support_tickets\(id,\s*user_id\)/i);
});

test('support messages are append-only for the application roles', () => {
  assert.match(migration, /GRANT SELECT, INSERT ON support_messages/i);
  assert.doesNotMatch(migration, /GRANT[^;]*\bUPDATE\b[^;]*ON support_messages/i);
  assert.doesNotMatch(migration, /GRANT[^;]*\bDELETE\b[^;]*ON support_messages/i);
});

test('customer and administrator support routes enforce server authentication', () => {
  assert.match(server, /app\.get\('\/api\/support\/tickets',\s*requireAuth/);
  assert.match(server, /app\.post\('\/api\/support\/tickets',\s*requireAuth/);
  assert.match(server, /app\.get\('\/api\/admin\/support\/tickets',\s*requireAuth,\s*requireAdmin/);
  assert.match(server, /app\.post\('\/api\/admin\/support\/tickets\/\:id\/messages',\s*requireAuth,\s*requireAdmin/);
});

test('customer ticket lookups are scoped to the authenticated user', () => {
  assert.match(server, /WHERE id = \$1 AND user_id = \$2/);
  assert.match(server, /WHERE user_id = \$1[\s\S]{0,100}ORDER BY updated_at DESC/);
});
