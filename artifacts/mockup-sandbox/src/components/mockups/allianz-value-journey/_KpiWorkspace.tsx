/**
 * Isolated entry point for the KPI workspace. Parent components can import this
 * underscore-prefixed module without changing the existing opportunity and
 * business-case workflow while its KPI screen is being integrated.
 */
export { KpiWorkspace } from "./KpiWorkspace";
export type {
  KpiAssociation,
  KpiAssociationKind,
  KpiAssociationRecord,
  KpiMeasure,
  KpiTrackingLevel,
  KpiWorkspaceProps,
} from "./KpiWorkspace";
