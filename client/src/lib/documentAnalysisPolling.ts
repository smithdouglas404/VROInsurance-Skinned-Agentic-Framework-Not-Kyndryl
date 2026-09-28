import { queryOptions } from "@tanstack/react-query";
import { getWhiteLabelDocumentAnalysis, isDocumentAnalysisAccessError } from "./documentUpload";

/** Auth failures pause all automatic reads, even with a cached running job.
 * refetch() is deliberately the sole explicit, read-only recovery operation.
 */
export function documentAnalysisOptions(configId: string | null) {
  return queryOptions({
    queryKey: ["/api/white-label/document-analysis", configId],
    queryFn: () => getWhiteLabelDocumentAnalysis(configId!),
    enabled: query => !!configId && !isDocumentAnalysisAccessError(query.state.error),
    retry: (count, error) => !isDocumentAnalysisAccessError(error) && count < 1,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    refetchInterval: query => {
      if (isDocumentAnalysisAccessError(query.state.error)) return false;
      const status = query.state.data?.job?.status;
      return status === "queued" || status === "running" ? 1500 : false;
    },
  });
}