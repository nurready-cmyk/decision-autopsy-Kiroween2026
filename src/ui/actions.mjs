// UI actions: the only place that calls the engines (through runner.mjs) and writes to the store.
import { store } from './store.mjs';
import { loadTable } from '../browser/load-table.mjs';
import { analyze, runSuite } from './runner.mjs';
import { saveLastInput } from './storage.mjs';

export async function loadLegacyTable() {
  store.set({ tableStatus: 'loading', tableError: null });
  try {
    const { text, table } = await loadTable();
    store.set({ tableStatus: 'ready', table, tableText: text });
  } catch (e) {
    store.set({
      tableStatus: 'error',
      tableError: { name: e?.name ?? 'Error', message: String(e?.message ?? e), code: e?.code ?? null, line: e?.line ?? null },
    });
    return;
  }
  runTestSuite('page-load');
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
