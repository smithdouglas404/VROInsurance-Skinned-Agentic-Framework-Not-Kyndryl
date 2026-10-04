import React, { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { outcomeRecordInputSchema, outcomeRecordKey } from "@shared/businessOutcomeRecords";
import type {
  OutcomeRecord,
  OutcomeRecordInput,
  OutcomeSubject,
} from "@shared/businessOutcomeRecords";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { parseNullableNumber } from "@/lib/outcomeRecordClient";

type EditorProps = {
  configId: string;
  canEdit: boolean;
  subjects: OutcomeSubject[];
  savedRecords: OutcomeRecord[];
  localRecords: OutcomeRecord[];
  onLocalRecordsChange: (records: OutcomeRecord[]) => void;
  onPersist: (input: OutcomeRecordInput, id?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

type Draft = {
  subjectKey: string;
  periodStart: string;
  periodEnd: string;
  baseline: string;
  target: string;
  actual: string;
  targetApproved: boolean;
  targetApprovalReference: string;
  evidence: string;
  evidenceUrl: string;
};

const emptyDraft = (): Draft => ({
  subjectKey: "",
  periodStart: "",
  periodEnd: "",
  baseline: "",
  target: "",
  actual: "",
  targetApproved: false,
  targetApprovalReference: "",
  evidence: "",
  evidenceUrl: "",
});

const subjectKey = (subject: Pick<OutcomeSubject, "kind" | "id">) => `${subject.kind}:${subject.id}`;

function draftFromRecord(record: OutcomeRecord): Draft {
  return {
    subjectKey: `${record.kind}:${record.subjectId}`,
    periodStart: record.periodStart,
    periodEnd: record.periodEnd,
    baseline: record.baseline === null ? "" : String(record.baseline),
    target: record.target === null ? "" : String(record.target),
    actual: record.actual === null ? "" : String(record.actual),
    targetApproved: record.targetApproved ?? false,
    targetApprovalReference: record.targetApprovalReference ?? "",
    evidence: record.evidence,
    evidenceUrl: record.evidenceUrl ?? "",
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function OutcomeRecordsEditor(props: EditorProps) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<OutcomeRecord | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selectedSubject = props.subjects.find((item) => subjectKey(item) === draft.subjectKey);
  const editingSaved = Boolean(editing && !editing.id.startsWith("local:"));
  const allRecords = useMemo(() => {
    if (props.canEdit) return props.savedRecords;
    const localKeys = new Set(props.localRecords.map(outcomeRecordKey));
    return [
      ...props.savedRecords.filter((record) => !localKeys.has(outcomeRecordKey(record))),
      ...props.localRecords,
    ];
  }, [props.canEdit, props.localRecords, props.savedRecords]);

  useEffect(() => {
    setOpen(false);
    setEditing(null);
    setDraft(emptyDraft());
    setError("");
  }, [props.configId]);

  const beginCreate = () => {
    setEditing(null);
    setDraft({ ...emptyDraft(), subjectKey: props.subjects[0] ? subjectKey(props.subjects[0]) : "" });
    setError("");
  };
  const beginEdit = (record: OutcomeRecord) => {
    setEditing(record);
    setDraft(draftFromRecord(record));
    setError("");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const subject = props.subjects.find((item) => subjectKey(item) === draft.subjectKey);
    if (!subject) return setError("Select an outcome subject.");
    const candidate = {
      kind: subject.kind,
      subjectId: subject.id,
      periodStart: draft.periodStart,
      periodEnd: draft.periodEnd,
      baseline: parseNullableNumber(draft.baseline),
      target: parseNullableNumber(draft.target),
      actual: parseNullableNumber(draft.actual),
      targetApproved: subject.kind === "roi" && draft.targetApproved,
      targetApprovalReference: subject.kind === "roi" && draft.targetApproved
        ? draft.targetApprovalReference.trim() || null : null,
      unit: subject.unit,
      direction: subject.direction,
      evidence: draft.evidence,
      evidenceUrl: draft.evidenceUrl.trim() || null,
    };
    const parsed = outcomeRecordInputSchema.safeParse(candidate);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the outcome values.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await props.onPersist(parsed.data, editing?.id);
      setEditing(null);
      setDraft(emptyDraft());
    } catch (cause) {
      setError(errorMessage(cause, "Unable to save the outcome record."));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (record: OutcomeRecord) => {
    const local = record.id.startsWith("local:");
    if (!window.confirm(local ? "Remove these local demo values?" : "Delete this recorded outcome? This cannot be undone.")) return;
    setError("");
    try {
      if (!props.canEdit || local) {
        props.onLocalRecordsChange(props.localRecords.filter((item) => item.id !== record.id));
      } else {
        await props.onDelete(record.id);
      }
      if (editing?.id === record.id) {
        setEditing(null);
        setDraft(emptyDraft());
      }
    } catch (cause) {
      setError(errorMessage(cause, "Unable to delete the outcome record."));
    }
  };

  const label = props.canEdit ? "Manage outcome records" : "Try local values";
  return (
    <section className="mt-3 border-t border-purple-100 pt-3" data-testid="outcome-records-controls">
      <Button type="button" variant="outline" size="sm" onClick={() => { setOpen((value) => !value); if (!open) beginCreate(); }}>
        {open ? <X className="mr-1 h-3.5 w-3.5" /> : <Plus className="mr-1 h-3.5 w-3.5" />}{label}
      </Button>
      {!props.canEdit && <p className="mt-1.5 text-[11px] font-medium text-amber-700">Local demo values—not saved</p>}
      {open && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3" data-testid="outcome-records-editor">
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label htmlFor={`outcome-subject-${props.configId}`}>Outcome subject</Label>
              <select
                id={`outcome-subject-${props.configId}`}
                value={draft.subjectKey}
                onChange={(event) => setDraft((value) => ({ ...value, subjectKey: event.target.value }))}
                className="mt-1 h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
                disabled={editingSaved}
                required
              >
                <option value="">Select a subject</option>
                {props.subjects.map((subject) => <option key={subjectKey(subject)} value={subjectKey(subject)}>{subject.name} · {subject.kind}</option>)}
              </select>
              {selectedSubject && <p className="mt-1 text-[11px] text-slate-500">Unit: {selectedSubject.unit} · Direction: {selectedSubject.direction}{editingSaved ? " · Subject cannot be changed for a saved row" : ""}</p>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label htmlFor="outcome-period-start">Period start</Label><Input id="outcome-period-start" type="date" value={draft.periodStart} onChange={(event) => setDraft((value) => ({ ...value, periodStart: event.target.value }))} required /></div>
              <div><Label htmlFor="outcome-period-end">Period end</Label><Input id="outcome-period-end" type="date" value={draft.periodEnd} onChange={(event) => setDraft((value) => ({ ...value, periodEnd: event.target.value }))} required /></div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(["baseline", "target", "actual"] as const).map((field) => <div key={field}>
                <Label htmlFor={`outcome-${field}`}>
                  {field === "actual"
                    ? `Current / actual${selectedSubject ? ` (${selectedSubject.unit})` : ""}`
                    : field === "target" && selectedSubject?.kind === "roi"
                      ? `ROI target (${selectedSubject.unit})`
                      : `${field[0].toUpperCase()}${field.slice(1)}${selectedSubject ? ` (${selectedSubject.unit})` : ""}`}
                </Label>
                <Input id={`outcome-${field}`} type="number" step="any" value={draft[field]} onChange={(event) => setDraft((value) => ({ ...value, [field]: event.target.value }))} placeholder="Blank" />
              </div>)}
            </div>
            {selectedSubject?.kind === "roi" && (
              <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.targetApproved}
                    onChange={(event) => setDraft((value) => ({
                      ...value,
                      targetApproved: event.target.checked,
                      targetApprovalReference: event.target.checked ? value.targetApprovalReference : "",
                    }))}
                    className="mt-0.5"
                  />
                  <span>I confirm this ROI target is an approved required return (0% break-even is not a hurdle).</span>
                </label>
                {draft.targetApproved && (
                  <div>
                    <Label htmlFor="outcome-roi-approval-reference">Approval reference</Label>
                    <textarea
                      id="outcome-roi-approval-reference"
                      className="mt-1 min-h-14 w-full rounded-md border border-input bg-white px-3 py-2 text-sm"
                      value={draft.targetApprovalReference}
                      onChange={(event) => setDraft((value) => ({ ...value, targetApprovalReference: event.target.value }))}
                      placeholder="Approval decision, meeting, document, or record ID"
                      required
                    />
                  </div>
                )}
              </div>
            )}
            <div><Label htmlFor="outcome-evidence">Evidence or assumption reference</Label><textarea id="outcome-evidence" className="mt-1 min-h-16 w-full rounded-md border border-input bg-white px-3 py-2 text-sm" value={draft.evidence} onChange={(event) => setDraft((value) => ({ ...value, evidence: event.target.value }))} required /></div>
            <div><Label htmlFor="outcome-evidence-url">Source URL (optional)</Label><Input id="outcome-evidence-url" type="url" placeholder="https://…" value={draft.evidenceUrl} onChange={(event) => setDraft((value) => ({ ...value, evidenceUrl: event.target.value }))} /></div>
            {error && <p className="text-xs font-medium text-red-700" role="alert">{error}</p>}
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={saving || props.subjects.length === 0}>{saving ? "Saving…" : props.canEdit ? (editing ? "Save changes" : "Add record") : "Apply local values"}</Button>
              {editing && <Button type="button" size="sm" variant="ghost" onClick={beginCreate}>Cancel edit</Button>}
            </div>
          </form>
          <div className="mt-4 border-t border-slate-200 pt-3">
            <p className="text-xs font-semibold text-slate-700">Recorded rows</p>
            {allRecords.length === 0 ? <p className="mt-2 text-xs text-slate-500">No outcome records yet.</p> : (
              <ul className="mt-2 space-y-2">
                {allRecords.map((record) => <li key={`${record.id}-${outcomeRecordKey(record)}`} className="flex items-start justify-between gap-2 rounded-md bg-white p-2 text-xs">
                  <div><p className="font-medium text-slate-800">{props.subjects.find((subject) => subject.kind === record.kind && subject.id === record.subjectId)?.name ?? record.subjectId}</p><p className="text-slate-500">{record.periodStart} – {record.periodEnd} · Actual {record.actual ?? "blank"} / target {record.target ?? "blank"} {record.unit}{record.id.startsWith("local:") ? " · Local" : ""}</p></div>
                  <div className="flex shrink-0">
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label="Edit outcome record" onClick={() => beginEdit(record)}><Pencil className="h-3.5 w-3.5" /></Button>
                    {(props.canEdit || record.id.startsWith("local:")) && <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-red-700" aria-label="Delete outcome record" onClick={() => remove(record)}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  </div>
                </li>)}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}