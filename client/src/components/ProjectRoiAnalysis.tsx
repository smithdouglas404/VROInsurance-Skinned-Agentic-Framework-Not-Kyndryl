import { TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRoiPercent, type buildProjectRoi } from "@shared/projectRoi";

export function ProjectRoiAnalysis({ roi }: { roi: ReturnType<typeof buildProjectRoi> }) {
  return (
    <Card data-testid="project-roi-analysis">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-purple-600" /> ROI Analysis
        </CardTitle>
        <p className="text-xs text-slate-500">Project planning estimates · not realized returns</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-lg bg-purple-50 p-4 text-center">
          <p className="text-sm text-gray-600">Expected ROI</p>
          <p className="text-2xl font-bold text-purple-700" data-testid="project-expected-roi">
            {formatRoiPercent(roi.expectedPercent)}
          </p>
          <p className="mt-1 text-xs text-purple-600">Recorded project forecast</p>
          {roi.expectedStatement && <p className="mt-2 text-xs text-slate-600">{roi.expectedStatement}</p>}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-lg bg-gray-50 p-3 text-center">
            <p className="text-xs text-gray-500">Projected IRR</p>
            <p className="mt-1 text-xl font-bold" data-testid="project-irr">{formatRoiPercent(roi.irrPercent)}</p>
            <p className="mt-1 text-xs text-gray-500">Annualized cash-flow return</p>
          </div>
          <div className="rounded-lg bg-gray-50 p-3 text-center">
            <p className="text-xs text-gray-500">Estimated Payback</p>
            <p className="mt-1 text-xl font-bold" data-testid="project-payback">{roi.paybackMonths ?? "Not recorded"}</p>
            {roi.paybackMonths !== null && <p className="mt-1 text-xs text-gray-500">months</p>}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
          <p className="font-medium text-slate-800">Basis and limitations</p>
          <p className="mt-1">Expected ROI comes from this project's record; IRR and payback come from its own financial model. ROI and IRR measure different things and are not interchangeable.</p>
          <p className="mt-2">The ROI horizon, supporting cash-flow assumptions and confidence assessment are not provided here. These estimates are not independently validated or company-reported results.</p>
        </div>
      </CardContent>
    </Card>
  );
}