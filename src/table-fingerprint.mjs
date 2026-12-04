// SHA-256 fingerprint of a decision-table source text. Pure: uses the Web Crypto API
// (crypto.subtle), which is available both in Node 22 and in modern browsers, so no Node
// APIs and no dependencies. The fingerprint identifies the exact rules in force, so a report
// records which table produced a decision and a saved review never carries over to a
// different rule set.

export async function tableFingerprint(text) {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
