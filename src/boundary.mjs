// Deterministic boundary sweep: generate many orders clustered right at the credit limit and
// run them through both engines to count where the migration defect changes a decision.
// Pure (no Node/DOM APIs): the same seed always yields the same cases, so the UI figure and the
// node:test property checks agree exactly. Money stays in integer cents.
import { runLegacy } from './legacy/engine.mjs';
import { runModern } from './modern/engine.mjs';
import { assessRisk } from './compare.mjs';

// mulberry32: a tiny, well-known deterministic PRNG. Same seed -> same sequence, everywhere.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULT_SEED = 0x5eed;
// Window around the limit (in cents) that exposure is swept across: -WINDOW .. +WINDOW.
const WINDOW = 50;

// Generate `count` orders whose exposure (balance + shipment) lands within a few cents of the
// credit limit. Balance is kept at or below the limit, so the balance-only modern engine always
// SHIPs; the legacy engine HOLDs exactly when exposure is over the limit. The exposure offset
// deterministically cycles through every value in -WINDOW..+WINDOW, so a one-cent-over case
// (offset +1) is always present — that is the smallest possible counterexample.
export function generateBoundaryCases(count = 1000, seed = DEFAULT_SEED) {
  const rand = mulberry32(seed);
  const span = 2 * WINDOW + 1;
  const cases = [];
  for (let i = 0; i < count; i += 1) {
    // Credit limit roughly $100k..$1M, varied by the seed but held to whole cents.
    const limit = 10000000 + Math.floor(rand() * 90000000);
    // Balance anywhere from 0 up to the limit (modern engine, balance-only, therefore SHIPs).
    const balance = Math.floor(rand() * (limit + 1));
    // Exposure offset sweeps the whole window deterministically; +1 is one cent over the limit.
    const offset = (i % span) - WINDOW;
    const targetExposure = limit + offset;
    const shipment = Math.max(0, targetExposure - balance);
    cases.push(Object.freeze({
      transactionId: `BSWEEP-${i}`,
      creditLimit: limit,
      outstandingBalance: balance,
      shipmentValue: shipment,
    }));
  }
  return cases;
}

// Run every generated case through both engines and report how many decisions diverge, plus the
// smallest counterexample — the divergence closest to the limit (smallest amount over it).
export function boundarySweep(table, { count = 1000, seed = DEFAULT_SEED } = {}) {
  const cases = generateBoundaryCases(count, seed);
  let divergences = 0;
  let smallest = null;
  for (const input of cases) {
    const legacy = runLegacy(table, input);
    const modern = runModern(input);
    if (legacy.decision !== modern.decision) {
      divergences += 1;
      const risk = assessRisk(legacy, modern, input);
      if (!smallest || risk.overLimitBy < smallest.overLimitBy) {
        smallest = {
          input,
          legacyDecision: legacy.decision,
          modernDecision: modern.decision,
          overLimitBy: risk.overLimitBy,
          amountAtRisk: risk.amountAtRisk,
        };
      }
    }
  }
  return Object.freeze({ total: cases.length, divergences, smallest, seed, count });
}
