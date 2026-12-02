// Browser-only table loading: fetch() then parseTable. Node uses src/node/load-table.mjs.
import { parseTable } from '../legacy/parser.mjs';

// Resolved against this module, so it works under any site subpath (e.g. GitHub Pages).
export const DEFAULT_TABLE_URL = new URL('../../data/credit-hold.dtable', import.meta.url);

export class TableLoadError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'TableLoadError';
    this.status = status ?? null;
  }
}

export async function loadTableText(url = DEFAULT_TABLE_URL) {
  let res;
  try {
    res = await fetch(url, { cache: 'no-cache' });
  } catch (e) {
    throw new TableLoadError(`Network error while loading the decision table (${e.message})`);
  }
  if (!res.ok) throw new TableLoadError(`The decision table returned HTTP ${res.status}`, res.status);
  return res.text();
}

export async function loadTable(url = DEFAULT_TABLE_URL) {
  const text = await loadTableText(url);
  return { text, table: parseTable(text) };
}
