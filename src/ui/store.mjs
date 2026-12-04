// Small shared state store for the UI. Holds engine outputs as produced; never derives decisions.

export function createStore(initial) {
  let state = Object.freeze({ ...initial });
  const listeners = new Set();
  return {
    get: () => state,
    set(patch) {
      const next = typeof patch === 'function' ? patch(state) : patch;
      state = Object.freeze({ ...state, ...next });
      for (const fn of [...listeners]) fn(state);
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export const store = createStore({
  tableStatus: 'loading', // loading | ready | error
  table: null, // the ACTIVE parsed legacy table — read by Analysis and Batch alike
  tableText: '', // source text of the active table
  tableSource: 'default', // default | custom — which legacy table is active
  tableFingerprint: '', // SHA-256 of the active table text (identifies the rules in force)
  defaultText: '', // shipped default source, kept so "Reset to default" needs no re-fetch
  tableError: null,
  tableRestoreWarning: null, // set if a saved custom table failed to load and was discarded
  suite: null, // latest test-suite run (page load or manual)
  analysis: null, // latest decision analysis
  inputsDirty: false, // form edited since the latest analysis
  evidenceMode: 'summary', // summary | detailed
  evidenceFilter: 'all', // all | differences
});

// Calls fn(state) now and whenever any value returned by select(state) changes (Object.is).
export function watch(select, fn) {
  let prev = null;
  const run = (s) => {
    const next = select(s);
    if (prev && next.length === prev.length && next.every((v, i) => Object.is(v, prev[i]))) return;
    prev = next;
    fn(s);
  };
  run(store.get());
  return store.subscribe(run);
}
