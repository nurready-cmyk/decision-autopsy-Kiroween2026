// JSON audit report: engine outputs exactly as produced, plus the separate human review.

export function buildAuditReport({ analysis, review, tableName, now = new Date() }) {
  const risk = analysis.risk ?? { amountAtRisk: 0, overLimitBy: 0 };
  return {
    reportType: 'Decision Autopsy audit report',
    schemaVersion: 2,
    timestamp: now.toISOString(),
    analysisRunAt: analysis.runAt,
    decisionTable: { name: tableName, source: 'data/credit-hold.dtable' },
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

// Batch report: the per-row results and totals from runBatch, plus any skipped rows.
// Engine outputs are copied exactly as produced; the UI only formats numbers for display.
export function buildBatchReport({ batch, source = 'batch', tableName, now = new Date() }) {
  return {
    reportType: 'Decision Autopsy batch report',
    schemaVersion: 1,
    timestamp: now.toISOString(),
    decisionTable: { name: tableName, source: 'data/credit-hold.dtable' },
    moneyUnit: 'integer cents',
    inputSource: source,
    totals: {
      count: batch.totals.count,
      matches: batch.totals.matches,
      discrepancies: batch.totals.discrepancies,
      parityRate: Number.isFinite(batch.totals.parityRate) ? batch.totals.parityRate : null,
      totalAtRisk: batch.totals.totalAtRisk,
      skipped: batch.skipped.length,
    },
    results: batch.rows.map((r) => ({
      input: r.input,
      legacyDecision: r.legacyDecision,
      modernDecision: r.modernDecision,
      status: r.status,
      amountAtRisk: r.amountAtRisk,
    })),
    skipped: batch.skipped.map((s) => ({
      index: s.index,
      transactionId: s.transactionId,
      code: s.code,
      field: s.field,
      reason: s.reason,
    })),
    note: 'Integer cents. amountAtRisk is the shipment the modern engine would wrongly release '
      + '(non-zero only when it SHIPS a transaction the legacy engine HOLDS). Skipped rows failed '
      + 'the shared input validation and are excluded from parity and totals.',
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

export function downloadJSON(filename, data) {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' });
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
