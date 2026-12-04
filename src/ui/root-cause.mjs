// One plain-language root-cause sentence for a discrepancy, built ONLY from the comparison's
// recorded trace differences — never hardcoded to this specific defect. It names the field the
// modern engine failed to read, the calculated value that came out differently, and the decision
// that changed, using human labels (not camelCase). If the traces differ in some other way, it
// describes whatever difference is present. Pure: safe to import in Node and the browser.
import { formatCents, fieldLabel } from './format.mjs';

const money = (v) => (typeof v === 'number' && Number.isSafeInteger(v) ? formatCents(v) : String(v));

export function rootCauseSentence(analysis) {
  if (!analysis || analysis.error || !analysis.comparison) return null;
  if (analysis.comparison.status !== 'DISCREPANCY') return null;
  const diffs = analysis.comparison.differences ?? [];

  // A field the legacy engine read but the modern engine did not.
  const unread = diffs.find((d) => d.kind === 'field-read' && d.legacy === 'read' && d.modern === 'not read');
  // A calculated value that came out differently between the engines.
  const computed = diffs.find((d) => d.kind === 'computed-value');
  const condition = diffs.find((d) => d.kind === 'condition-outcome');
  const decision = diffs.find((d) => d.kind === 'decision');

  let cause;
  if (unread && computed) {
    cause = `The modern engine never read ${fieldLabel(unread.subject)}, so ${fieldLabel(computed.subject)} `
      + `came out as ${money(computed.modern)} instead of ${money(computed.legacy)}`;
  } else if (computed) {
    cause = `${fieldLabel(computed.subject)} came out as ${money(computed.modern)} in the modern engine `
      + `instead of ${money(computed.legacy)}`;
  } else if (unread) {
    cause = `The modern engine never read ${fieldLabel(unread.subject)}, which the legacy engine used`;
  } else if (condition) {
    cause = `Condition ${condition.subject} came out ${String(condition.modern).toUpperCase()} in the modern engine `
      + `instead of ${String(condition.legacy).toUpperCase()}`;
  } else if (decision) {
    cause = `The two engines reached different decisions (${decision.legacy} vs ${decision.modern})`;
  } else {
    return null;
  }

  if (decision && (unread || computed || condition)) {
    cause += `, which changed the decision from ${decision.legacy} to ${decision.modern}`;
  }
  return `${cause}.`;
}
