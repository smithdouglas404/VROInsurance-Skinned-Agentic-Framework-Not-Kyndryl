/**
 * Backwards-compatible adapter entry point.
 * Tenant-scoped, deterministic operating-view projections. The strict
 * evidence adapter remains separate. No writes or automatic agent execution.
 */
export { operatingAiopsSource as aiopsSimulator } from "./aiopsOperatingView";