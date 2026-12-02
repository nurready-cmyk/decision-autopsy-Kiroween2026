// Node-only file loading. Browsers use fetch() and call parseTable themselves.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseTable } from '../legacy/parser.mjs';

export const DEFAULT_TABLE_PATH = fileURLToPath(new URL('../../data/credit-hold.dtable', import.meta.url));

export async function loadTableText(path = DEFAULT_TABLE_PATH) {
  return readFile(path, 'utf8');
}

export async function loadTable(path = DEFAULT_TABLE_PATH) {
  return parseTable(await loadTableText(path));
}
