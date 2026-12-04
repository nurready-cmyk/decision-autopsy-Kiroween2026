// JSON audit report: engine outputs exactly as produced, plus the separate human review.

// Provenance of the decision table that produced these results. `file` names the shipped
// source only when the DEFAULT table is active; a custom table is never labelled as
// data/credit-hold.dtable. The full text and its SHA-256 pin down the exact rules in force.
function tableProvenance({ tableName, tableSource = 'default', tableText = '', tableFingerprint = '' }) {
  return {
    name: tableName,
    source: tableSource, // 'default' | 'custom'
    file: tableSource === 'default' ? 'data/credit-hold.dtable' : null,
    sha256: tableFingerprint || null,
    text: tableText,
  };
}

export function buildAuditReport({
  analysis, review, tableName, tableSource, tableText, tableFingerprint, now = new Date(),
}) {
  const risk = analysis.risk ?? { amountAtRisk: 0, overLimitBy: 0 };
  return {
    reportType: 'Decision Autopsy audit report',
    schemaVersion: 3,
    timestamp: now.toISOString(),
    analysisRunAt: analysis.runAt,
    decisionTable: tableProvenance({ tableName, tableSource, tableText, tableFingerprint }),
    moneyUnit: 'integer cents',
    input: analysis.input,
    results: {
      legacy: { decision: analysis.legacy.decision, trace: analysis.legacy.trace },
      modern: { decision: analysis.modern.decision, trace: analysis.modern.trace },
    },
    comparison: { status: analysis.comparison.status, differences: analysis.comparison.differences },
    riskAssessment: {
      amountAtRisk: risk.amountAtRisk,
      overLimitBy: risk.overLimitBy,
      note: 'Integer cents. amountAtRisk is the shipment the modern engine would wrongly release '
        + '(non-zero only when it SHIPS a transaction the legacy engine HOLDS). overLimitBy is legacy '
        + 'exposure minus the credit limit.',
    },
    explanation: analysis.comparison.explanation,
    review: {
      status: review.status,
      comment: review.comment,
      updatedAt: review.updatedAt,
      note: 'Human review only. It never changes the engine results above.',
    },
  };
}

// Batch report: the per-row results and totals from runBatch, plus skipped rows. Structural
// rejects (bad cell count, duplicate id) and shared-validation rejects are both listed.
// Engine outputs are copied exactly as produced; the UI only formats numbers for display.
export function buildBatchReport({
  batch, source = 'batch', tableName, tableSource, tableText, tableFingerprint, now = new Date(),
}) {
  const invalidRows = (batch.invalidRows ?? []).map((s) => ({
    index: s.index, transactionId: s.transactionId, code: s.code, field: null, reason: s.reason, stage: 'structure',
  }));
  const validationSkipped = batch.skipped.map((s) => ({
    index: s.index, transactionId: s.transactionId, code: s.code, field: s.field, reason: s.reason, stage: 'validation',
  }));
  const skipped = [...invalidRows, ...validationSkipped];
  return {
    reportType: 'Decision Autopsy batch report',
    schemaVersion: 2,
    timestamp: now.toISOString(),
    decisionTable: tableProvenance({ tableName, tableSource, tableText, tableFingerprint }),
    moneyUnit: 'integer cents',
    inputSource: source,
    totals: {
      count: batch.totals.count,
      matches: batch.totals.matches,
      discrepancies: batch.totals.discrepancies,
      parityRate: Number.isFinite(batch.totals.parityRate) ? batch.totals.parityRate : null,
      totalAtRisk: batch.totals.totalAtRisk,
      skipped: skipped.length,
    },
    results: batch.rows.map((r) => ({
      input: r.input,
      legacyDecision: r.legacyDecision,
      modernDecision: r.modernDecision,
      modernSource: r.modernSource ?? 'demo-engine',
      status: r.status,
      amountAtRisk: r.amountAtRisk,
    })),
    skipped,
    note: 'Integer cents. amountAtRisk is the shipment that would be wrongly released when the compared '
      + 'system SHIPS a transaction the legacy table HOLDS. The compared system is shown per row in '
      + 'modernSource: "demo-engine" is the built-in modern engine; "external" is the HOLD/SHIP decision '
      + 'you supplied for your own system (no trace exists for an external system — only the legacy trace does). '
      + 'Skipped rows were not computed: stage "structure" means a malformed or duplicate row rejected before '
      + 'either engine ran; stage "validation" means the shared input validation rejected it. None are counted '
      + 'in parity or totals.',
  };
}

export function batchReportFileName(report) {
  const stamp = report.timestamp.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return `decision-autopsy-batch-${stamp}.json`;
}

export function reportFileName(report) {
  const id = String(report.input.transactionId).replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 40) || 'transaction';
  const stamp = report.timestamp.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return `decision-autopsy-${id}-${stamp}.json`;
}

export function downloadFile(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadJSON(filename, data) {
  downloadFile(filename, `${JSON.stringify(data, null, 2)}\n`, 'application/json');
}
