import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  let filePath = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--file') {
      if (i + 1 >= argv.length) {
        throw new Error('Missing path argument after --file.');
      }
      filePath = argv[i + 1];
      i += 1;
    } else if (arg.startsWith('--file=')) {
      filePath = arg.slice('--file='.length);
      if (!filePath) {
        throw new Error('Missing path value in --file=<path>.');
      }
    }
  }
  return { filePath };
}

function parseEnvFile(content) {
  const env = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const withoutExport = trimmed.startsWith('export ')
      ? trimmed.slice('export '.length).trim()
      : trimmed;
    const eqIdx = withoutExport.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = withoutExport.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = withoutExport.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
  return env;
}

const CHECK_GROUPS = [
  {
    title: 'Required for Web (Vercel)',
    required: true,
    checks: [
      { key: 'DATABASE_URL', minLength: 1 },
      { key: 'SESSION_SECRET', minLength: 16 },
      { key: 'INTERNAL_API_SECRET', minLength: 16 },
      { key: 'NEXT_PUBLIC_SOCKET_URL', minLength: 1 },
      { key: 'SOCKET_SERVER_INTERNAL_URL', minLength: 1 },
    ],
  },
  {
    title: 'Required for Socket Host',
    required: true,
    checks: [
      { key: 'DATABASE_URL', minLength: 1 },
      { key: 'SESSION_SECRET', minLength: 16 },
      { key: 'INTERNAL_API_SECRET', minLength: 16 },
      { key: 'CORS_ORIGIN', minLength: 1 },
    ],
  },
  {
    title: 'Recommended',
    required: false,
    checks: [
      { key: 'TRUST_PROXY_HOPS', minLength: 1 },
      { key: 'ADMIN_ACCESS_KEY', minLength: 1 },
    ],
  },
];

function evaluateCheck(env, check) {
  const raw = env[check.key];
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  const length = trimmed.length;
  const passed = length >= check.minLength;
  return { key: check.key, minLength: check.minLength, length, passed };
}

function main() {
  const { filePath } = parseArgs(process.argv.slice(2));
  let targetEnv = process.env;
  let sourceLabel = 'process.env';

  if (filePath) {
    const resolved = path.resolve(process.cwd(), filePath);
    if (!fs.existsSync(resolved)) {
      console.error(`[verify:env] Env file not found: ${filePath}`);
      process.exit(1);
    }
    targetEnv = parseEnvFile(fs.readFileSync(resolved, 'utf8'));
    sourceLabel = filePath;
  }

  console.log(`IPL Bid Wars — Production Env Audit (${sourceLabel})`);
  console.log('Values are never printed; showing key status and trimmed length only.\n');

  let hasFailure = false;
  let warningCount = 0;

  for (const group of CHECK_GROUPS) {
    console.log(`${group.title}:`);
    for (const check of group.checks) {
      const result = evaluateCheck(targetEnv, check);
      if (result.passed) {
        console.log(`  [PASS] ${result.key} (len=${result.length})`);
      } else if (group.required) {
        hasFailure = true;
        const reason =
          result.length === 0
            ? 'missing'
            : `len=${result.length}, min=${result.minLength}`;
        console.log(`  [FAIL] ${result.key} (${reason})`);
      } else {
        warningCount += 1;
        console.log(`  [WARN] ${result.key} (missing)`);
      }
    }
    console.log('');
  }

  if (hasFailure) {
    console.error(
      `[verify:env] FAILED: One or more required production env vars are missing or too short (warnings=${warningCount}).`
    );
    process.exit(1);
  }

  console.log(
    `[verify:env] PASSED: All required production env vars are configured (warnings=${warningCount}).`
  );
}

try {
  main();
} catch (err) {
  console.error(
    `[verify:env] ERROR: ${err instanceof Error ? err.message : String(err)}`
  );
  process.exit(1);
}
