// UI actions: the only place that calls the engines (through runner.mjs) and writes to the store.
// The active legacy table lives in a single controller (createActiveTable); every view reads the
// parsed table from the store, so applying an edited table affects Analysis and Batch together.
import { store } from './store.mjs';
import { loadTableText } from '../browser/load-table.mjs';
import { createActiveTable } from '../legacy/active-table.mjs';
import { analyze, runSuite } from './runner.mjs';
import { saveLastInput, loadCustomTable, saveCustomTable, clearCustomTable } from './storage.mjs';

// Single source of truth for the active legacy table (created once the default text loads).
let active = null;

// Push the controller's current state into the store so all views re-render from one source.
function publishActiveTable() {
  store.set({
    tableStatus: 'ready',
    tableError: null,
    table: active.table,
    tableText: active.text,
    tableSource: active.isCustom ? 'custom' : 'default',
    defaultText: active.defaultText,
  });
}

// Re-run whatever is already on screen so an applied/reset table takes effect everywhere.
function rerunAfterTableChange() {
  runTestSuite('table-change');
  const { analysis } = store.get();
  if (analysis) store.set({ analysis: analyze(active.table, analysis.input), inputsDirty: false });
}

export async function loadLegacyTable() {
  store.set({ tableStatus: 'loading', tableError: null });
  try {
    const defaultText = await loadTableText();
    active = createActiveTable(defaultText); // parses the shipped default (throws if broken)
  } catch (e) {
    active = null;
    store.set({
      tableStatus: 'error',
      tableError: { name: e?.name ?? 'Error', message: String(e?.message ?? e), code: e?.code ?? null, line: e?.line ?? null },
    });
    return;
  }
  // Restore a previously applied custom table, if any. A saved table that no longer parses
  // (e.g. a format change between versions) is discarded silently so the app still boots.
  const saved = loadCustomTable();
  if (saved !== null) {
    const res = active.apply(saved);
    if (!res.ok) clearCustomTable();
  }
  publishActiveTable();
  runTestSuite('page-load');
}

// Apply edited table text. On success it becomes the active legacy table everywhere and is
// persisted; on failure the previous valid table stays active and the parser error is returned.
export function applyLegacyTable(text) {
  if (!active) return { ok: false, error: { code: null, line: null, message: 'The legacy table is not loaded yet.' } };
  const res = active.apply(text);
  if (!res.ok) {
    const e = res.error;
    return { ok: false, error: { name: e?.name ?? 'Error', message: String(e?.message ?? e), code: e?.code ?? null, line: e?.line ?? null } };
  }
  saveCustomTable(active.text);
  publishActiveTable();
  rerunAfterTableChange();
  return { ok: true };
}

// Discard the custom table and restore the shipped default everywhere.
export function resetLegacyTable() {
  if (!active) return { ok: false };
  active.reset();
  clearCustomTable();
  publishActiveTable();
  rerunAfterTableChange();
  return { ok: true };
}

export function runTestSuite(trigger = 'manual') {
  const { table } = store.get();
  if (!table) return null;
  const suite = runSuite(table, trigger);
  store.set({ suite });
  return suite;
}

export function runAnalysis(input) {
  const { table } = store.get();
  if (!table) return null;
  const analysis = analyze(table, input);
  store.set({ analysis, inputsDirty: false });
  saveLastInput(analysis.input);
  return analysis;
}

export const markInputsDirty = (dirty) => {
  if (store.get().inputsDirty !== dirty) store.set({ inputsDirty: dirty });
};
