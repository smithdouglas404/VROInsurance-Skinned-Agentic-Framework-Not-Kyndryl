import { Badge } from "@/components/ui/badge";
import { getProjectStatus, type ProjectStatusTone } from "@shared/projectStatus";

const styles: Record<ProjectStatusTone, { badge: string; border: string }> = {
  green: { badge: "border-green-500 text-green-700 bg-green-50", border: "border-l-green-500" },
  amber: { badge: "border-amber-500 text-amber-800 bg-amber-50", border: "border-l-amber-500" },
  red: { badge: "border-red-500 text-red-700 bg-red-50", border: "border-l-red-500" },
  neutral: { badge: "border-slate-300 text-slate-700 bg-slate-50", border: "border-l-slate-300" },
};

export function getProjectStatusStyles(status: unknown) {
  return styles[getProjectStatus(status).tone];
}

export function ProjectStatusBadge({ status, showLabel = true, className = "", "data-testid": testId }: {
  status: unknown;
  showLabel?: boolean;
  className?: string;
  "data-testid"?: string;
}) {
  const presentation = getProjectStatus(status);
  return (
    <Badge
      variant="outline"
      className={`${styles[presentation.tone].badge} ${className}`}
      title="Delivery health uses recorded status and available indicators. Priority is a separate measure."
      aria-label={`Delivery status: ${presentation.label}`}
      data-testid={testId}
    >
      {showLabel ? "Status: " : ""}{presentation.label}
    </Badge>
  );
}