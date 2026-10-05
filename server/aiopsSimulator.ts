/**
 * Backwards-compatible adapter entry point.
 * Runtime RNG-based statistics have been replaced with scoped evidence and
 * explicit capacity assumptions. No writes or automatic agent execution.
 */
export { evidenceAiopsSource as aiopsSimulator } from "./aiopsEvidence";