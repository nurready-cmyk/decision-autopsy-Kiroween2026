// Pure CSV parsing for Batch Check. No DOM or Node APIs, so it runs in the browser and in
// node:test. It only tokenizes and does structural validation (cell count, duplicate ids);
// money conversion and the business rules stay in src/input.mjs and the shared engines.
//
// Delimiter: a line that contains a TAB is treated as tab-separated (so thousands separators
// like 100,000 survive a spreadsheet paste); otherwise it is comma-separated. Double-quoted
// cells keep their commas ("100,000" is one cell). A doubled quote ("") is a literal quote.

import { dollarsToCents } from './input.mjs';

const MONEY_COLS = ['creditLimit', 'outstandingBalance', 'shipmentValue'];

// Upload size cap for a pasted/loaded CSV file (read locally; nothing is uploaded anywhere).
export const MAX_CSV_BYTES = 1024 * 1024; // 1 MB

// Cap on the number of orders a single batch run processes, so the app never produces a report
// larger than the verifier accepts (and the page never locks up on a huge paste). The view caps
// to this many rows and tells the user when it does.
export const MAX_BATCH_ROWS = 10000;

// A ready-to-use template: a header plus example rows, including the optional externalDecision
// column (one empty, one SHIP, one HOLD). Designed to parse with zero invalid and zero skipped
// rows (see the test).
export function batchTemplateCsv() {
  return [
    'transactionId,creditLimit,outstandingBalance,shipmentValue,externalDecision',
    'SO-1001,100000,40000,25000,',
    'SO-2001,100000,92000,15000,SHIP',
    'SO-3001,50000,60000,10000,HOLD',
    '',
  ].join('\n');
}

// Heuristic: does the first data line look semicolon-separated? True only when it does NOT split
// into multiple cells by comma/tab but does by ';'. Used to warn instead of guessing decimal
// commas (we never reinterpret ',' as a decimal point).
export function looksSemicolonSeparated(text) {
  const firstLine = String(text).split(/\r?\n/).find((l) => l.trim() !== '');
  if (!firstLine) return false;
  if (splitCells(firstLine).length > 1) return false;
  return firstLine.split(';').length > 2;
}

// Split one line into trimmed cells, honouring quotes and the chosen delimiter.
export function splitCells(line) {
  const delimiter = line.includes('\t') ? '\t' : ',';
  const cells = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i += 1; } else { quoted = false; }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      cells.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}

// parseBatchCsv(text, { columns })
//   -> { records, invalidRows }
//
// records     — one object per well-formed row, ready for runBatch. Money cells are converted
//               with the shared dollarsToCents; a cell that will not convert is kept as its raw
//               text (and an absent cell left absent) so runBatch's shared input validation
//               reports it as skipped with a coded reason.
//   invalidRows — rows rejected here for a structural reason (wrong number of cells, duplicate
//                 transaction id). Each is { index, transactionId, code, reason }; they are
//                 never run through an engine.
//
// `columns` lets Stage 2 accept an optional extra column; by default a row must have exactly
// the transaction id plus the three money columns (4 cells).
export function parseBatchCsv(text, options = {}) {
  const extraColumns = Array.isArray(options.columns) ? options.columns : [];
  const minCells = 1 + MONEY_COLS.length; // id + three money columns
  const maxCells = minCells + extraColumns.length;
  const records = [];
  const invalidRows = [];
  const seenIds = new Map(); // transactionId -> first row index
  let index = 0;

  for (const rawLine of String(text).split(/\r?\n/)) {
    if (rawLine.trim() === '') continue;
    const cells = splitCells(rawLine);
    if ((cells[0] ?? '').toLowerCase() === 'transactionid') continue; // header row
    const rowIndex = index;
    index += 1;
    const transactionId = cells[0] ?? '';

    if (cells.length < minCells || cells.length > maxCells) {
      const expected = maxCells === minCells
        ? `exactly ${minCells}`
        : `${minCells} or ${maxCells}`;
      invalidRows.push({
        index: rowIndex,
        transactionId,
        code: 'BAD_CELL_COUNT',
        reason: `expected ${expected} cells (transaction id + amounts) but found ${cells.length}`,
      });
      continue;
    }

    if (transactionId !== '' && seenIds.has(transactionId)) {
      invalidRows.push({
        index: rowIndex,
        transactionId,
        code: 'DUPLICATE_ID',
        reason: `duplicate transaction ID "${transactionId}" (first seen in row ${seenIds.get(transactionId) + 1})`,
      });
      continue;
    }
    if (transactionId !== '') seenIds.set(transactionId, rowIndex);

    const record = { transactionId };
    MONEY_COLS.forEach((field, i) => {
      const raw = cells[i + 1];
      if (raw === undefined || raw === '') return; // leave absent -> validation reports MISSING
      try {
        record[field] = dollarsToCents(raw, field);
      } catch {
        record[field] = raw; // keep the bad text; shared validation will reject it
      }
    });
    extraColumns.forEach((field, i) => {
      const raw = cells[minCells + i];
      if (raw !== undefined && raw !== '') record[field] = raw;
    });
    records.push(record);
  }

  return { records, invalidRows };
}
