#!/usr/bin/env node
import { chmodSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gitDir = join(root, '.git');

if (!existsSync(gitDir)) {
  process.exit(0);
}

const hooksDir = join(gitDir, 'hooks');
mkdirSync(hooksDir, { recursive: true });

const pushGuard = join(root, 'scripts/public-push-guard.mjs');
const commitGuard = join(root, 'scripts/commit-msg-guard.mjs');
const prepareCommitGuard = join(root, 'scripts/prepare-commit-msg-guard.mjs');

const prePushPath = join(hooksDir, 'pre-push');
writeFileSync(
  prePushPath,
  `#!/bin/sh
# Installed by scripts/install-git-hooks.mjs (pnpm prepare). Do not edit by hand.
remote="$1"
exec node "${pushGuard}" hook "$remote"
`,
  { mode: 0o755 },
);
chmodSync(prePushPath, 0o755);

const commitMsgPath = join(hooksDir, 'commit-msg');
writeFileSync(
  commitMsgPath,
  `#!/bin/sh
# Installed by scripts/install-git-hooks.mjs (pnpm prepare). Do not edit by hand.
exec node "${commitGuard}" "$1"
`,
  { mode: 0o755 },
);
chmodSync(commitMsgPath, 0o755);

const prepareCommitPath = join(hooksDir, 'prepare-commit-msg');
writeFileSync(
  prepareCommitPath,
  `#!/bin/sh
# Installed by scripts/install-git-hooks.mjs (pnpm prepare). Do not edit by hand.
exec node "${prepareCommitGuard}" "$1" "$2" "$3"
`,
  { mode: 0o755 },
);
chmodSync(prepareCommitPath, 0o755);
