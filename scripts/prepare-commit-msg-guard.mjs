#!/usr/bin/env node
/**
 * Strips Co-authored-by trailers for cursoragent@cursor.com before the commit is created.
 * Installed as .git/hooks/prepare-commit-msg via scripts/install-git-hooks.mjs.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const path = process.argv[2];
if (!path) process.exit(0);

const source = process.argv[3] ?? '';
if (source === 'merge' || source === 'squash') process.exit(0);

const cursorAgentCoAuthor =
  /^Co-authored-by:\s*.+\s*<cursoragent@cursor\.com>\s*$/gim;

const message = readFileSync(path, 'utf8');
const cleaned = message.replace(cursorAgentCoAuthor, '').replace(/\n{3,}/g, '\n\n').trimEnd();
if (cleaned !== message) {
  writeFileSync(path, cleaned ? `${cleaned}\n` : '', 'utf8');
}