import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import UniversalValueWorkspaceV2 from "@/components/value/v2/UniversalValueWorkspaceV2";
import { useCompanyConfig, useCompanyConfigResolved } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { useWebSocketContext } from "@/contexts/WebSocketContext";
import type { UnifiedWorkbenchData } from "@shared/unifiedWorkbench";
import "@/components/value/v2/unified-workbench-host.css";

/**
 * Approved V2 Unified Workbench, ported verbatim from the design sandbox and fed with
 * the tenant's records. The host only restores the font and base styles the approved
 * design was rendered with.
 *
 * Development only: `?dataset=design-sample` renders the approved design's own sample
 * records so the parity scripts can pixel-compare structure and styling against the
 * design source.
 */
export default function UnifiedWorkbenchV2Page() {
  const company = useCompanyConfig();
  const companyResolved = useCompanyConfigResolved();
  const { isConnected, sendMessage } = useWebSocketContext();
  const designSample = import.meta.env.DEV
    && new URLSearchParams(window.location.search).get("dataset") === "design-sample";
  useEffect(() => {
    if (!designSample && company.id && isConnected) {
      sendMessage({ type: "subscribe_vro", configId: company.id });
    }
  }, [company.id, designSample, isConnected, sendMessage]);
  const query = useQuery({
    queryKey: ["unified-workbench", company.id],
    enabled: !designSample && companyResolved && Boolean(company.id),
    staleTime: 60_000,
    refetchOnReconnect: true,
    queryFn: async () => {
      const response = await tenantFetch("/api/unified-workbench", { headers: { "x-config-id": company.id } });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
      return body as UnifiedWorkbenchData;
    },
  });

  if (designSample) {
    return (
      <div className="uv2-host" data-testid="unified-workbench-v2">
        <UniversalValueWorkspaceV2 />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="uv2-host uv2-host--status" role="alert" data-testid="unified-workbench-v2-error">
        <strong>The Unified Workbench could not load its records.</strong>
        <span>{query.error instanceof Error ? query.error.message : "Please retry."}</span>
        <button type="button" onClick={() => query.refetch()}>Retry</button>
      </div>
    );
  }
  if (!query.data) {
    return <div className="uv2-host uv2-host--status" aria-busy="true" data-testid="unified-workbench-v2-loading">Loading the Unified Workbench…</div>;
  }
  if (!query.data.journeys.length) {
    return <div className="uv2-host uv2-host--status" data-testid="unified-workbench-v2-empty">No opportunities, Business Cases or projects are recorded for this workspace yet.</div>;
  }
  return (
    <div className="uv2-host" data-testid="unified-workbench-v2">
      <UniversalValueWorkspaceV2 data={query.data} configId={company.id} />
    </div>
  );
}
