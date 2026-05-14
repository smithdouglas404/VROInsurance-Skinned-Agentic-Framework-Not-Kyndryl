// Task #27 — AIOps & Observability adapter interface.
//
// `IAiopsSource` defines the read-only surface used by the AIOps & Observability
// page and the cross-page widgets. v1 has a single implementation
// (`server/aiopsSimulator.ts`) that derives deterministic per-tenant outputs
// from existing observability tables. A future real provider (Datadog /
// New Relic / Dynatrace / …) can implement the same interface without UI
// changes.
//
// Every method takes a `configId` so callers MUST scope per tenant. The
// simulator implementation reads via `storage.scoped(configId)` (or the
// equivalent tenant-bound reads on `IStorage`) so this stays multi-tenant safe.

import type {
  AiopsResourceAllocation,
  AiopsAutomation,
  AiopsValueManagement,
  AiopsGovernance,
  AiopsCrossPageSummary,
} from '@shared/schema';

export interface IAiopsSource {
  getResourceAllocation(configId: string): Promise<AiopsResourceAllocation>;
  getAutomation(configId: string): Promise<AiopsAutomation>;
  getValueManagement(configId: string): Promise<AiopsValueManagement>;
  getGovernance(configId: string): Promise<AiopsGovernance>;
  /** Combined payload powering the FinOps / Planning / Value-Streams widgets. */
  getCrossPageSummary(configId: string): Promise<AiopsCrossPageSummary>;
}
