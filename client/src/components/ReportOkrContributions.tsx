import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { useCompanyConfig } from "@/lib/company-config-context";
import { tenantFetch } from "@/lib/queryClient";
import { projectDetailPath } from "@/lib/projectNavigation";
import type { ReportOkrContributionReply } from "@shared/reportOkrContributions";

const ALLIANZ_ID = "ce735bf9-0af1-4f6c-a5d6-2bc36204a9de";
export function ReportOkrContributions({ objectiveId, projectId }: { objectiveId?: string; projectId?: string }) {
  const company = useCompanyConfig();
  const query = useQuery<ReportOkrContributionReply>({
    queryKey: ["/api/allianz/report-okr-links", company.id],
    enabled: company.id === ALLIANZ_ID,
    queryFn: async () => {
      const response = await tenantFetch("/api/allianz/report-okr-links", { headers: { "x-config-id": company.id } });
      if (!response.ok) throw new Error("Contribution links could not be loaded.");
      const result: ReportOkrContributionReply = await response.json();
      if (result.configId !== company.id) throw new Error("The company changed. Refresh the linked initiatives.");
      return result;
    },
    staleTime: 15000,
  });
  if (company.id !== ALLIANZ_ID) return null;
  if (query.isLoading) return <p className="p-3 text-xs text-gray-500">Loading contribution links…</p>;
  if (query.isError) return <div role="alert" className="p-3 text-sm text-red-700">Contribution links could not be loaded. <button className="underline" onClick={() => void query.refetch()}>Retry</button></div>;
  const links = query.data?.links.filter(link => objectiveId ? link.objectiveId === objectiveId : link.projectId === projectId) || [];
  if (!links.length) return null;
  const projectLinks = [...new Map(links.map(link => [link.projectId, link])).values()];
  return <section className="rounded-lg border bg-white p-4" data-testid={objectiveId ? `okr-contributions-${objectiveId}` : "project-report-key-results"}>
    <h3 className="mb-3 text-sm font-semibold">{objectiveId ? "Contributing initiatives and value streams" : "Report-linked objectives and key results"}</h3>
    <div className="space-y-3">
      {objectiveId ? projectLinks.map(link => <div key={link.projectId} className="border-t pt-2 text-xs">
        <Link href={projectDetailPath(link.projectId)} className="font-medium text-blue-700 underline">{link.projectName}</Link>
        <p className="mt-1 text-gray-600">{link.contribution} · {link.projectStatus}</p>
        {link.valueStream && <Link className="mt-1 inline-block text-blue-700 underline" href={`/dashboard/vro?stream=${encodeURIComponent(link.valueStream.id)}`}>{link.valueStream.name}</Link>}
        <div className="mt-1 space-y-1">{links.filter(item => item.projectId === link.projectId).map(item => <p key={item.keyResultId}>Supports: {item.keyResult}</p>)}</div>
      </div>) : links.map(link => <div key={link.keyResultId} className="border-t pt-2 text-xs">
        <Link className="font-medium text-blue-700 underline" href={`/dashboard/okr?objective=${encodeURIComponent(link.objectiveId)}&kr=${encodeURIComponent(link.keyResultId)}`}>{link.objective}</Link>
        <p className="mt-1">{link.keyResult}</p><p className="mt-1 text-gray-500">Measurement period · {link.fiscalYear}</p>
        {link.sourceUrl && <a className="mt-1 inline-block text-blue-700 underline" href={link.sourceUrl} target="_blank" rel="noreferrer">Source report</a>}
      </div>)}
    </div>
  </section>;
}
