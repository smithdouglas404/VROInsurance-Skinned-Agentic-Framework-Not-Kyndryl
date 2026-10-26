import UniversalValueWorkspaceV2 from "@/components/value/v2/UniversalValueWorkspaceV2";
import "@/components/value/v2/unified-workbench-host.css";

/**
 * Approved V2 Unified Workbench, ported verbatim from the design sandbox.
 * The host only restores the font and base styles the approved design was rendered with.
 */
export default function UnifiedWorkbenchV2Page() {
  return (
    <div className="uv2-host" data-testid="unified-workbench-v2">
      <UniversalValueWorkspaceV2 />
    </div>
  );
}
