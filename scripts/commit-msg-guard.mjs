#!/usr/bin/env node
/**
 * Rejects commit messages that credit Cursor as co-author (keeps GitHub contributors accurate).
 * Installed as .git/hooks/commit-msg via scripts/install-git-hooks.mjs.
 */
import { readFileSync } from 'node:fs';

const path = process.argv[2];
if (!path) process.exit(0);

const message = readFileSync(path, 'utf8');
if (/^Co-authored-by:\s*.+\s*<cursoragent@cursor\.com>\s*$/im.test(message)) {
  console.error(
    '\nCommit message credits cursoragent@cursor.com as co-author.\n' +
      'Drop that trailer so Salad-man3/ribat lists only human contributors.\n',
  );
  process.exit(1);
}