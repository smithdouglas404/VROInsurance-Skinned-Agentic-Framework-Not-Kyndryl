import { useEffect, useRef, useState, type FormEvent } from "react";
import type { KpiProjectCoverage } from "@shared/kpiCoverage";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createProjectKpiDraft,
  saveProjectKpi,
  type OwnerKpiScope,
  type EditableProjectKpi,
  type ProjectKpiDraft,
} from "@/lib/projectKpiForm";

interface Props {
  configId: string;
  projects: KpiProjectCoverage[];
  businessSegments?: Array<{ id: string; name: string }>;
  record?: EditableProjectKpi;
  initialProjectId?: string;
  initialScope?: OwnerKpiScope;
  isActive: () => boolean;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}

export function ProjectKpiForm({ configId, projects, businessSegments = [], record, initialProjectId, initialScope = "project", isActive, onSaved, onCancel }: Props) {
  const [draft, setDraft] = useState(() => createProjectKpiDraft(record, initialProjectId, initialScope));
  const [changeReason, setChangeReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const project = projects.find((item) => item.projectId === draft.projectId);
  const scope = draft.scope || "project";
  const canChooseOwner = scope === "organization" || (scope === "business-segment" ? businessSegments.length > 0 : projects.length > 0);
  const update = <K extends keyof ProjectKpiDraft>(key: K, value: ProjectKpiDraft[K]) =>
    setDraft((previous) => ({ ...previous, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setError("");
    try {
      await saveProjectKpi({ configId, isActive, draft, projects, businessSegments, recordId: record?.id, changeReason, signal: controller.signal });
      await onSaved();
    } catch (cause) {
      if (!controller.signal.aborted && isActive()) setError(cause instanceof Error ? cause.message : "KPI could not be saved.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" data-testid="project-kpi-form">
      <p className="text-sm text-muted-foreground">
        Enter an approved target and verified measurement evidence at the selected scope. Source-fed organizational and segment facts remain read-only.
        If no actual is available, explicitly mark it unavailable and explain the gap in the evidence.
      </p>
      {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
      <fieldset disabled={saving} className="space-y-4">
        <div className="space-y-1">
          <Label htmlFor="kpi-scope">Tracking scope</Label>
          <select id="kpi-scope" required disabled={!!record} className="w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60" value={scope} onChange={(event) => update("scope", event.target.value as OwnerKpiScope)}>
            <option value="organization">Organization</option>
            <option value="business-segment">Business segment</option>
            <option value="project">Project</option>
          </select>
          {scope === "project" && (
            <div className="space-y-1">
              <Label htmlFor="kpi-project">Owning project</Label>
              <select id="kpi-project" required disabled={!!record} className="w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60" value={draft.projectId} onChange={(event) => update("projectId", event.target.value)}>
                <option value="">Select a project</option>
                {projects.map((item) => <option key={item.projectId} value={item.projectId}>{item.projectName}</option>)}
              </select>
              <p className="text-xs text-muted-foreground" data-testid="kpi-owning-division">Division: {project ? project.divisionName : "Select an owning project first"} (set by project ownership)</p>
            </div>
          )}
          {scope === "business-segment" && (
            <div className="space-y-1">
              <Label htmlFor="kpi-business-segment">Owning business segment</Label>
              <select id="kpi-business-segment" required disabled={!!record} className="w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60" value={draft.businessUnitId} onChange={(event) => update("businessUnitId", event.target.value)}>
                <option value="">Select a business segment</option>
                {businessSegments.map((segment) => <option key={segment.id} value={segment.id}>{segment.name}</option>)}
              </select>
            </div>
          )}
          {record && <p className="text-xs text-muted-foreground">KPI scope and ownership are fixed; existing project and business links cannot be reassigned.</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-name">KPI name</Label>
          <Input id="kpi-name" required value={draft.name} onChange={(event) => update("name", event.target.value)} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="kpi-actual">Verified actual value</Label>
            <Input id="kpi-actual" inputMode="decimal" required={!draft.actualUnavailable} disabled={draft.actualUnavailable} value={draft.currentValue} onChange={(event) => update("currentValue", event.target.value)} />
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={draft.actualUnavailable} onChange={(event) => update("actualUnavailable", event.target.checked)} />
              Actual unavailable (save without a measurement)
            </label>
          </div>
          <div className="space-y-1">
            <Label htmlFor="kpi-target">Approved target</Label>
            <Input id="kpi-target" inputMode="decimal" required value={draft.targetValue} onChange={(event) => update("targetValue", event.target.value)} />
            <p className="text-xs text-muted-foreground">Use the approved value, including zero or negative targets.</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="kpi-unit">Unit</Label>
            <Input id="kpi-unit" required value={draft.unit} onChange={(event) => update("unit", event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="kpi-direction">Improvement direction</Label>
            <select id="kpi-direction" required className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={draft.improvementDirection} onChange={(event) => update("improvementDirection", event.target.value)}>
              <option value="">Select direction</option>
              <option value="higher">Higher is better</option>
              <option value="lower">Lower is better</option>
            </select>
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-period">Reporting period</Label>
          <Input id="kpi-period" required value={draft.reportingPeriod} onChange={(event) => update("reportingPeriod", event.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-evidence">Verified evidence / source</Label>
          <textarea id="kpi-evidence" required rows={3} className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={draft.dataSource} onChange={(event) => update("dataSource", event.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="kpi-evidence-url">Evidence URL (optional)</Label>
          <Input id="kpi-evidence-url" type="url" value={draft.dataSourceUrl} onChange={(event) => update("dataSourceUrl", event.target.value)} />
        </div>
        {record && (
          <div className="space-y-1">
            <Label htmlFor="kpi-change-reason">Reason for change</Label>
            <textarea
              id="kpi-change-reason"
              required
              maxLength={2000}
              rows={3}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={changeReason}
              onChange={(event) => setChangeReason(event.target.value)}
              placeholder="Explain why this KPI record is being updated"
              data-testid="kpi-change-reason"
            />
            <p className="text-xs text-muted-foreground">
              Required for the immutable audit history · {changeReason.length.toLocaleString()} / 2,000
            </p>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button type="submit" disabled={saving || !canChooseOwner || (!!record && !changeReason.trim())}>{saving ? "Saving…" : record ? "Save changes" : "Create KPI"}</Button>
        </div>
      </fieldset>
    </form>
  );
}