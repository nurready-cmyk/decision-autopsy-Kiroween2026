// UI actions: the only place that calls the engines (through runner.mjs) and writes to the store.
// The active legacy table lives in a single controller (createActiveTable); every view reads the
// parsed table from the store, so applying an edited table affects Analysis and Batch together.
import { store } from './store.mjs';
import { loadTableText } from '../browser/load-table.mjs';
import { createActiveTable } from '../legacy/active-table.mjs';
import { tableFingerprint } from '../table-fingerprint.mjs';
import { analyze, runSuite } from './runner.mjs';
import { saveLastInput, loadCustomTable, saveCustomTable, clearCustomTable } from './storage.mjs';

// Single source of truth for the active legacy table (created once the default text loads).
let active = null;

// Push the controller's current state into the store so all views re-render from one source.
// The table fields update synchronously so every view re-renders at once; the SHA-256
// fingerprint (Web Crypto is async) follows a moment later and is applied only if the active
// text has not changed in the meantime.
function publishActiveTable() {
  const text = active.text;
  store.set({
    tableStatus: 'ready',
    tableError: null,
    table: active.table,
    tableText: text,
    tableSource: active.isCustom ? 'custom' : 'default',
    tableFingerprint: '',
    defaultText: active.defaultText,
  });
  tableFingerprint(text)
    .then((fp) => { if (store.get().tableText === text) store.set({ tableFingerprint: fp }); })
    .catch(() => {});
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
  // or no longer evaluates (dry-run) is discarded, the app falls back to the default, and the
  // user is told — rather than booting with a silently broken or stale custom table.
  const saved = loadCustomTable();
  if (saved !== null) {
    const res = active.apply(saved);
    if (!res.ok) {
      clearCustomTable();
      const detail = [res.error?.code, res.error?.line ? `line ${res.error.line}` : null].filter(Boolean).join(' · ');
      store.set({
        tableRestoreWarning: `A custom decision table saved in this browser could not be loaded${detail ? ` (${detail})` : ''} and was discarded. The default table is now active.`,
      });
    }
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
  if (analysis.error) {
    // The engines could not evaluate this input: mark the verdict stale and do not persist it.
    store.set({ analysis, inputsDirty: true });
    return analysis;
  }
  store.set({ analysis, inputsDirty: false });
  saveLastInput(analysis.input);
  return analysis;
}

export const markInputsDirty = (dirty) => {
  if (store.get().inputsDirty !== dirty) store.set({ inputsDirty: dirty });
};
