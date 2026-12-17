#!/usr/bin/env node

/**
 * Lets the local database send pushes: stores in its Vault the address at which it reaches the
 * local Edge Functions and the local secret key, which send-push checks. The hosted project keeps
 * its own two secrets in its Vault. Run it once a local database is up (`npm run db:start`), and
 * again after `npm run db:reset`; then serve the function with `npx supabase functions serve send-push`.
 *
 * Run: npm run db:local-pushes
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// The project's own Supabase CLI, run by Node itself so that no shell is involved.
const cli = path.join(root, 'node_modules', 'supabase', 'dist', 'supabase.js');
// The Edge Functions as the database sees them, inside the local stack's Docker network.
const FUNCTIONS_URL = 'http://kong:8000';

function supabase(args) {
  return execFileSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

const status = JSON.parse(supabase(['status', '-o', 'json']));
const secretKey = status.SECRET_KEY;
if (!/^sb_secret_[\w-]+$/.test(secretKey ?? '')) {
  console.error('No local secret key: is the local Supabase running (npm run db:start)?');
  process.exit(1);
}

const secrets = JSON.stringify({ project_url: FUNCTIONS_URL, secret_key: secretKey });
const sql = `
do $$
declare
  v_secrets constant jsonb := '${secrets}';
  v_name text;
begin
  for v_name in select jsonb_object_keys(v_secrets) loop
    perform vault.update_secret(s.id, v_secrets ->> v_name) from vault.secrets s where s.name = v_name;
    if not found then
      perform vault.create_secret(v_secrets ->> v_name, v_name);
    end if;
  end loop;
end
$$;
`;

const dir = mkdtempSync(path.join(tmpdir(), 'vibeish-'));
try {
  const file = path.join(dir, 'local-push-setup.sql');
  writeFileSync(file, sql);
  supabase(['db', 'query', '--file', file]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`The local database calls send-push at ${FUNCTIONS_URL} once \`npx supabase functions serve send-push\` runs.`);
