// The single source of truth for the "active" legacy decision table.
//
// Both the single Analysis and the Batch Check read the active parsed table through here,
// so applying an edited table affects every view at once. The engines and parser are reused
// unchanged: this module only decides which parsed table is currently active.
//
// Pure module — no Node or browser APIs. The UI layer wraps it with localStorage persistence
// (src/ui/actions.mjs, src/ui/storage.mjs); tests exercise it directly.
import { parseTable, TableParseError } from './parser.mjs';
import { runLegacy } from './engine.mjs';
import { CASES } from '../cases.mjs';

// Dry-run a parsed table through every shared case. A table can parse cleanly yet still throw
// at evaluation (e.g. an overflowing COMPUTE), so this proves it evaluates before it is made
// active or persisted. Returns a coded TableParseError on the first failing case.
function dryRun(parsed) {
  for (const k of CASES) {
    try {
      runLegacy(parsed, k.input);
    } catch (e) {
      return new TableParseError('DRYRUN_FAILED', `table parses but fails on case ${k.id}: ${e.message}`, e.line ?? null);
    }
  }
  return null;
}

export function createActiveTable(defaultText, options = {}) {
  if (typeof defaultText !== 'string') {
    throw new TypeError('createActiveTable requires the default table text as a string');
  }
  // Parse the shipped default eagerly. A broken default is a genuine load failure and
  // is surfaced to the caller rather than hidden.
  const defaultTable = parseTable(defaultText, options);

  let text = defaultText;
  let table = defaultTable;
  let custom = false;

  return {
    // Current active parsed table (frozen by the parser). Read by Analysis and Batch.
    get table() { return table; },
    // Source text of the active table (shown in the editor and the "View source" panel).
    get text() { return text; },
    // True when an edited table is active; false when the shipped default is active.
    get isCustom() { return custom; },
    // The shipped default source, kept so "Reset to default" needs no re-fetch.
    get defaultText() { return defaultText; },

    // Parse + validate edited text with the existing parser.
    //   success -> it becomes the active table; returns { ok: true, table }.
    //   failure -> the previous valid table stays active; returns { ok: false, error }.
    // The error is the parser's TableParseError (carrying .code and .line).
    apply(nextText) {
      let parsed;
      try {
        parsed = parseTable(nextText, options);
      } catch (error) {
        // Keep the previously active table untouched; report the coded error.
        return { ok: false, error };
      }
      // Reject a table that parses but cannot evaluate, before it becomes active or is saved.
      const dryRunError = dryRun(parsed);
      if (dryRunError) return { ok: false, error: dryRunError };
      text = String(nextText);
      table = parsed;
      custom = true;
      return { ok: true, table: parsed };
    },

    // Discard any custom table and restore the shipped default.
    reset() {
      text = defaultText;
      table = defaultTable;
      custom = false;
      return { ok: true, table: defaultTable };
    },
  };
}

export { TableParseError };
