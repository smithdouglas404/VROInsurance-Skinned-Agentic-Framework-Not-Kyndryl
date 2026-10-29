import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { AlertCircle, ArrowDownToLine, ArrowRight, Check, FileSpreadsheet, FileUp, LoaderCircle, X } from "lucide-react";
import "./business-case-workbook-mapper.css";

export type WorkbookMappingTarget = {
  key: string;
  label: string;
  kind: "text" | "number" | "boolean" | "enum" | "id";
  options?: { value: string; label: string }[];
};

export type WorkbookMappingPayload = {
  file: File;
  sourceFileName: string;
  fileSha256: string;
  sheetName: string;
  headerRow: number;
  rowNumber: number;
  mappings: { sourceColumn: string; targetField: string; cellAddress: string; value: unknown }[];
  values: Record<string, unknown>;
};

export type BusinessCaseWorkbookMapperProps = {
  targets: WorkbookMappingTarget[];
  currentValues: Record<string, unknown>;
  sourceOpportunityName?: string;
  onApply: (payload: WorkbookMappingPayload) => Promise<void>;
  onCancel: () => void;
};

type WorkbookState = {
  file: File;
  workbook: XLSX.WorkBook;
  rows: unknown[][];
};

export function isWorkbookCellBlank(value: unknown): boolean {
  return value == null || (typeof value === "string" && value.trim() === "");
}

export function formatWorkbookCell(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toLocaleDateString();
  if (typeof value === "boolean") return value ? "True" : "False";
  return String(value);
}

export function coerceWorkbookValue(value: unknown, target: WorkbookMappingTarget): unknown {
  if (target.kind === "text" || target.kind === "id") return String(value).trim();
  if (target.kind === "number") {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    const normalized = String(value).trim().replace(/,/g, "");
    if (!normalized) throw new Error("Enter a number or leave this source cell blank.");
    const parsed = Number(normalized);
    if (!Number.isFinite(parsed)) throw new Error(`“${String(value)}” is not a valid number.`);
    return parsed;
  }
  if (target.kind === "boolean") {
    if (typeof value === "boolean") return value;
    const normalized = String(value).trim().toLowerCase();
    if (["true", "yes", "y", "1"].includes(normalized)) return true;
    if (["false", "no", "n", "0"].includes(normalized)) return false;
    throw new Error(`“${String(value)}” is not a recognized true/false value.`);
  }
  if (target.kind === "enum") {
    const normalized = String(value).trim().toLocaleLowerCase();
    const match = target.options?.find(option =>
      option.value.toLocaleLowerCase() === normalized || option.label.toLocaleLowerCase() === normalized);
    if (match) return match.value;
    throw new Error(`“${String(value)}” does not match an available option.`);
  }
  return value;
}

function uniqueColumnNames(rawHeaders: unknown[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((value, index) => {
    const base = formatWorkbookCell(value).trim() || `Column ${index + 1}`;
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base} (${count})`;
  });
}

function displayCurrentValue(value: unknown): string {
  if (value == null || value === "") return "No existing value";
  if (typeof value === "object") {
    try { return JSON.stringify(value); } catch { return "Existing value"; }
  }
  return String(value);
}

export function BusinessCaseWorkbookMapper({
  targets, currentValues, sourceOpportunityName, onApply, onCancel,
}: BusinessCaseWorkbookMapperProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [workbookState, setWorkbookState] = useState<WorkbookState | null>(null);
  const [sheetName, setSheetName] = useState("");
  const [headerRow, setHeaderRow] = useState(1);
  const [selectedRow, setSelectedRow] = useState(2);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const rows = workbookState?.rows || [];
  const headerIndex = Math.max(0, headerRow - 1);
  const columns = useMemo(() => uniqueColumnNames(rows[headerIndex] || []), [rows, headerIndex]);
  const availableDataRows = useMemo(() => rows
    .map((row, index) => ({ row, rowNumber: index + 1 }))
    .filter(item => item.rowNumber > headerRow && item.row.some(value => !isWorkbookCellBlank(value))),
  [rows, headerRow]);
  const sampleRows = availableDataRows.slice(0, 5);
  const chosenRow = selectedRow > headerRow ? rows[selectedRow - 1] || [] : [];
  const mappedTargets = Object.entries(mappings).filter(([, column]) => column);
  const mappedValuePreview = useMemo(() => {
    const byName = new Map(columns.map((name, index) => [name, index]));
    return mappedTargets.map(([targetKey, sourceColumn]) => {
      const target = targets.find(item => item.key === targetKey);
      const colIndex = byName.get(sourceColumn);
      const raw = colIndex == null ? undefined : chosenRow[colIndex];
      let value: unknown = undefined;
      let conversionError = "";
      if (!isWorkbookCellBlank(raw) && target) {
        try { value = coerceWorkbookValue(raw, target); }
        catch (cause) { conversionError = cause instanceof Error ? cause.message : "Value could not be converted."; }
      }
      return { targetKey, sourceColumn, raw, value, conversionError, target };
    });
  }, [mappedTargets, columns, chosenRow, targets]);
  const conversionErrors = mappedValuePreview.filter(item => item.conversionError);

  const loadFile = async (file?: File) => {
    if (!file) return;
    setError("");
    setSuccess("");
    setMappings({});
    if (file.size > 5 * 1024 * 1024) {
      setWorkbookState(null);
      setError("This file is larger than 5 MB. Choose a smaller Excel or CSV workbook.");
      return;
    }
    if (!/\.(xlsx|xls|xlsm|csv)$/i.test(file.name)) {
      setWorkbookState(null);
      setError("Choose an Excel workbook (.xlsx, .xls, .xlsm) or CSV file.");
      return;
    }
    setLoading(true);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
      if (!workbook.SheetNames.length) throw new Error("No worksheets were found in this file.");
      const firstSheet = workbook.SheetNames[0];
      const firstRows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[firstSheet], {
        header: 1, defval: "", raw: true, blankrows: true,
      });
      if (!firstRows.length) throw new Error("The selected worksheet is empty.");
      setWorkbookState({ file, workbook, rows: firstRows });
      setSheetName(firstSheet);
      setHeaderRow(1);
      setSelectedRow(Math.min(2, firstRows.length));
    } catch (cause) {
      setWorkbookState(null);
      setError(cause instanceof Error ? cause.message : "The workbook could not be read.");
    } finally {
      setLoading(false);
    }
  };

  const chooseSheet = (name: string) => {
    if (!workbookState) return;
    setSheetName(name);
    const nextRows = XLSX.utils.sheet_to_json<unknown[]>(workbookState.workbook.Sheets[name], {
      header: 1, defval: "", raw: true, blankrows: true,
    });
    setWorkbookState({ ...workbookState, rows: nextRows });
    setHeaderRow(1);
    setSelectedRow(Math.min(2, nextRows.length));
    setMappings({});
  };

  const setHeaderRowValue = (value: number) => {
    const next = Math.max(1, Math.min(value || 1, Math.max(1, rows.length - 1)));
    setHeaderRow(next);
    setSelectedRow(next + 1);
    setMappings({});
  };

  const setTargetMapping = (targetKey: string, sourceColumn: string) => {
    setMappings(previous => {
      const next = { ...previous };
      if (!sourceColumn) delete next[targetKey];
      else next[targetKey] = sourceColumn;
      return next;
    });
  };

  const downloadTemplate = () => {
    const headers = targets.map(target => target.label);
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([headers]);
    sheet["!cols"] = headers.map(header => ({ wch: Math.max(18, Math.min(36, header.length + 4)) }));
    XLSX.utils.book_append_sheet(workbook, sheet, "Business Case");
    XLSX.writeFile(workbook, "allianz-business-case-template.xlsx");
  };

  const applyProposal = async () => {
    if (!workbookState) return;
    setError("");
    setSuccess("");
    if (!mappedTargets.length) {
      setError("Map at least one workbook column before staging a proposal.");
      return;
    }
    if (conversionErrors.length) {
      setError("Resolve the highlighted values before staging this proposal.");
      return;
    }
    setApplying(true);
    try {
      const digestBuffer = await crypto.subtle.digest("SHA-256", await workbookState.file.arrayBuffer());
      const fileSha256 = Array.from(new Uint8Array(digestBuffer), byte => byte.toString(16).padStart(2, "0")).join("");
      const byName = new Map(columns.map((name, index) => [name, index]));
      const nextMappings: WorkbookMappingPayload["mappings"] = [];
      const values: Record<string, unknown> = {};
      for (const [targetField, sourceColumn] of mappedTargets) {
        const target = targets.find(item => item.key === targetField);
        const colIndex = byName.get(sourceColumn);
        if (!target || colIndex == null) continue;
        const raw = chosenRow[colIndex];
        // Empty source cells are deliberately omitted so existing Opportunity values remain untouched.
        if (isWorkbookCellBlank(raw)) continue;
        const value = coerceWorkbookValue(raw, target);
        const cellAddress = XLSX.utils.encode_cell({ r: selectedRow - 1, c: colIndex });
        // Keep raw cell evidence separately from the typed value staged in the form.
        nextMappings.push({ sourceColumn, targetField, cellAddress, value: raw });
        values[targetField] = value;
      }
      await onApply({
        file: workbookState.file,
        sourceFileName: workbookState.file.name,
        fileSha256,
        sheetName,
        headerRow,
        rowNumber: selectedRow,
        mappings: nextMappings,
        values,
      });
      setSuccess("Proposal staged in the draft. Use the normal Save and approval steps to continue.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The proposal could not be staged.");
    } finally {
      setApplying(false);
    }
  };

  return (
    <section className="bc-workbook" aria-labelledby="bc-workbook-title">
      <header className="bc-workbook__header">
        <div className="bc-workbook__identity">
          <span className="bc-workbook__mark" aria-hidden="true"><FileSpreadsheet size={20} /></span>
          <div>
            <p className="bc-workbook__eyebrow">ALLIANZ VRO · DRAFT INTAKE</p>
            <h2 id="bc-workbook-title">Map a workbook</h2>
            <p className="bc-workbook__subtitle">
              {sourceOpportunityName
                ? <>Prepare a source-backed proposal for <strong>{sourceOpportunityName}</strong>.</>
                : "Bring workbook values into this Business Case draft for review."}
            </p>
          </div>
        </div>
        <button className="bc-workbook__icon-button" type="button" onClick={onCancel} aria-label="Close workbook mapping">
          <X size={18} />
        </button>
      </header>

      <div className="bc-workbook__governance" role="note">
        <span className="bc-workbook__governance-icon"><AlertCircle size={17} /></span>
        <p><strong>Human review stays in control.</strong> Apply only stages a proposal in the draft. Normal Save and approval remain required.</p>
      </div>

      <div className="bc-workbook__toolbar">
        <div className="bc-workbook__file-action">
          <input ref={inputRef} id="bc-workbook-file" className="bc-workbook__file-input" type="file"
            accept=".xlsx,.xls,.xlsm,.csv" aria-label="Choose an Excel or CSV workbook"
            onChange={event => { void loadFile(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
          <button className="bc-workbook__button bc-workbook__button--primary" type="button"
            onClick={() => inputRef.current?.click()} disabled={loading || applying}>
            {loading ? <LoaderCircle className="bc-workbook__spin" size={17} /> : <FileUp size={17} />}
            {loading ? "Reading workbook…" : workbookState ? "Choose another file" : "Choose workbook"}
          </button>
          <span className="bc-workbook__file-hint">Excel or CSV · up to 5 MB</span>
        </div>
        <button className="bc-workbook__button bc-workbook__button--quiet" type="button" onClick={downloadTemplate}>
          <ArrowDownToLine size={16} /> Download blank template
        </button>
      </div>

      {error && <div className="bc-workbook__alert" role="alert"><AlertCircle size={17} /><span>{error}</span></div>}
      {success && <div className="bc-workbook__success" role="status"><Check size={17} /><span>{success}</span></div>}
      {loading && <div className="bc-workbook__loading" role="status" aria-live="polite">
        <span className="bc-workbook__skeleton bc-workbook__skeleton--wide" />
        <span className="bc-workbook__skeleton" />
        <span className="bc-workbook__skeleton bc-workbook__skeleton--short" />
        <span>Reading sheet names, headers and preview rows…</span>
      </div>}

      {!workbookState && !loading && (
        <div className="bc-workbook__empty">
          <div className="bc-workbook__empty-art" aria-hidden="true"><FileSpreadsheet size={26} /></div>
          <div><h3>Start with a workbook</h3>
            <p>Choose a file to inspect its sheets and a small preview. Nothing is changed until you stage and then save the draft.</p></div>
        </div>
      )}

      {workbookState && !loading && (
        <>
          <div className="bc-workbook__file-summary">
            <span className="bc-workbook__file-icon"><FileSpreadsheet size={18} /></span>
            <div className="bc-workbook__file-name"><strong>{workbookState.file.name}</strong><span>{(workbookState.file.size / 1024).toFixed(1)} KB · {workbookState.workbook.SheetNames.length} sheet{workbookState.workbook.SheetNames.length === 1 ? "" : "s"}</span></div>
            <span className="bc-workbook__file-tag">LOCAL PREVIEW</span>
          </div>

          <div className="bc-workbook__source-controls">
            <div className="bc-workbook__field">
              <label htmlFor="bc-workbook-sheet">Worksheet</label>
              <select id="bc-workbook-sheet" value={sheetName} onChange={event => chooseSheet(event.target.value)}>
                {workbookState.workbook.SheetNames.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
            </div>
            <div className="bc-workbook__field bc-workbook__field--compact">
              <label htmlFor="bc-workbook-header-row">Header row</label>
              <input id="bc-workbook-header-row" type="number" min={1} max={Math.max(1, rows.length - 1)}
                value={headerRow} onChange={event => setHeaderRowValue(Number(event.target.value))} />
            </div>
            <div className="bc-workbook__field bc-workbook__field--compact">
              <label htmlFor="bc-workbook-source-row">Source row</label>
              <input id="bc-workbook-source-row" type="number" min={headerRow + 1} max={Math.max(headerRow + 1, rows.length)}
                value={selectedRow} onChange={event => setSelectedRow(Math.max(headerRow + 1, Math.min(Number(event.target.value) || headerRow + 1, Math.max(headerRow + 1, rows.length))))} />
            </div>
          </div>

          {columns.length === 0 ? (
            <div className="bc-workbook__inline-empty" role="status">No headers found on row {headerRow}. Choose a different header row.</div>
          ) : (
            <>
              <div className="bc-workbook__preview-heading">
                <div><span className="bc-workbook__step">01</span><h3>Inspect source</h3></div>
                <span>Up to 5 sample rows · row {selectedRow} selected</span>
              </div>
              <div className="bc-workbook__table-wrap" role="region" aria-label="Workbook header and sample row preview" tabIndex={0}>
                <table className="bc-workbook__table">
                  <thead><tr><th scope="col">Row</th>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
                  <tbody>
                    <tr className="bc-workbook__header-row"><th scope="row">Header · {headerRow}</th>{columns.map((column, index) =>
                      <td key={`${column}-${index}`}>{formatWorkbookCell(rows[headerIndex]?.[index]) || <span className="bc-workbook__muted">Unnamed</span>}</td>)}</tr>
                    {sampleRows.length ? sampleRows.map(({ row, rowNumber }) => (
                      <tr key={rowNumber} className={selectedRow === rowNumber ? "is-selected" : ""}
                        onClick={() => setSelectedRow(rowNumber)} aria-selected={selectedRow === rowNumber}>
                        <th scope="row"><button className="bc-workbook__row-select" type="button"
                          aria-label={`Select source row ${rowNumber}`} aria-pressed={selectedRow === rowNumber}
                          onClick={() => setSelectedRow(rowNumber)}>{rowNumber}{selectedRow === rowNumber && <Check size={13} />}</button></th>
                        {columns.map((column, index) => <td key={`${column}-${index}`}>{formatWorkbookCell(row[index]) || <span className="bc-workbook__blank">Blank</span>}</td>)}
                      </tr>
                    )) : <tr><td colSpan={columns.length + 1} className="bc-workbook__no-rows">No populated data rows below this header.</td></tr>}
                  </tbody>
                </table>
              </div>

              <div className="bc-workbook__mapping-heading">
                <div><span className="bc-workbook__step">02</span><h3>Map to Business Case</h3></div>
                <span>Each target can be mapped once</span>
              </div>
              <div className="bc-workbook__mapping-list">
                {targets.map(target => {
                  const selectedSource = mappings[target.key] || "";
                  const mappedPreview = mappedValuePreview.find(item => item.targetKey === target.key);
                  const sourceValue = mappedPreview?.raw;
                  return (
                    <div className="bc-workbook__mapping-row" key={target.key}>
                      <div className="bc-workbook__target">
                        <strong>{target.label}</strong>
                        <span>{target.kind} · existing: {displayCurrentValue(currentValues[target.key])}</span>
                      </div>
                      <ArrowRight className="bc-workbook__map-arrow" size={16} aria-hidden="true" />
                      <div className="bc-workbook__source-select">
                        <label className="bc-workbook__sr-only" htmlFor={`bc-map-${target.key}`}>Workbook column for {target.label}</label>
                        <select id={`bc-map-${target.key}`} value={selectedSource}
                          onChange={event => setTargetMapping(target.key, event.target.value)}>
                          <option value="">Do not map</option>
                          {columns.map(column => {
                            const usedByOther = Object.entries(mappings).some(([key, value]) => key !== target.key && value === column);
                            return <option key={column} value={column} disabled={usedByOther}>{column}{usedByOther ? " · already mapped" : ""}</option>;
                          })}
                        </select>
                        <span className={`bc-workbook__value-preview${mappedPreview?.conversionError ? " is-error" : ""}`}>
                          {!selectedSource ? "Choose a source column" : isWorkbookCellBlank(sourceValue)
                            ? "Blank cell — existing value will be kept"
                            : mappedPreview?.conversionError || `Preview: ${formatWorkbookCell(mappedPreview?.value)}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="bc-workbook__blank-note">
                Blank workbook cells are skipped. They never clear or replace values already prefilled from the Opportunity.
              </p>
            </>
          )}
        </>
      )}

      <footer className="bc-workbook__footer">
        <span className="bc-workbook__footer-note">Source file and row details accompany every mapped value.</span>
        <div className="bc-workbook__footer-actions">
          <button className="bc-workbook__button bc-workbook__button--quiet" type="button" onClick={onCancel} disabled={applying}>Cancel</button>
          <button className="bc-workbook__button bc-workbook__button--primary" type="button"
            onClick={() => { void applyProposal(); }} disabled={!workbookState || applying || loading || !columns.length || !availableDataRows.some(item => item.rowNumber === selectedRow)}>
            {applying ? <LoaderCircle className="bc-workbook__spin" size={17} /> : <Check size={17} />}
            {applying ? "Staging proposal…" : "Apply to draft"}
          </button>
        </div>
      </footer>
    </section>
  );
}

export default BusinessCaseWorkbookMapper;
