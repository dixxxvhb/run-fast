// Proves runfast.sql + its tests against the real database, then rolls everything back.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
writeFileSync('.check.sql', `begin;\n${readFileSync('supabase/runfast.sql', 'utf8')}\n${readFileSync('supabase/runfast-tests.sql', 'utf8')}\nrollback;`);
try {
  const out = execFileSync('node', ['scripts/sb.mjs', 'sql', '.check.sql']).toString();
  console.log(out); if (!out.startsWith('201')) process.exitCode = 1;
} finally { rmSync('.check.sql'); }
