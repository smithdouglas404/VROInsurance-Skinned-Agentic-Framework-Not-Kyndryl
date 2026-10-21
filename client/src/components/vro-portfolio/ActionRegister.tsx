import { useState } from "react";
import { CalendarClock, Check, PencilLine, Plus, Save, X } from "lucide-react";
import { vroActionHistory, type VroAction, type VroBenefit, type VroPortfolioState } from "@shared/vroPortfolio";
import { Button, Field, StatusPill } from "./ui";

type Draft = VroAction;
const editableFields: (keyof VroAction)[] = ["benefitId", "title", "owner", "dueDate", "status", "evidence", "cause", "cadence"];
const newDraft = (benefitId: string): Draft => ({ id: crypto.randomUUID(), benefitId, title: "", owner: "", dueDate: new Date(Date.now()+7*86400000).toISOString().slice(0,10), status: "open", evidence: "", cause: "", cadence: "once" });

export function ActionRegister({ actions, benefits, events = [], pending, onSave }: {
  actions: VroAction[]; benefits: VroBenefit[]; events?: VroPortfolioState["events"]; pending: boolean; onSave: (action: VroAction) => Promise<void | boolean>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const startEdit = (action: VroAction) => { setDraft({ ...action }); setEditing(action.id); setError(null); };
  const startCreate = () => { const selected = benefits[0]; if (!selected) return; const d = newDraft(selected.id); setDraft(d); setEditing(d.id); setError(null); };
  const update = (key: keyof VroAction, value: string) => setDraft(current => current ? { ...current, [key]: value } as VroAction : current);
  const actionDraft = draft;
  const unchanged = !!actionDraft && actions.some(a => a.id === actionDraft.id && editableFields.every(field => a[field] === actionDraft[field]));
  const submit = async () => {
    if (!draft || !draft.title.trim() || !draft.owner.trim() || !draft.cause.trim() || !draft.dueDate || pending) return;
    try { const result = await onSave({ ...draft, title: draft.title.trim(), owner: draft.owner.trim(), cause: draft.cause.trim() }); if(result===false){setError("The action was not saved. Review the workspace error above and retry.");return;} setSavedId(draft.id); setEditing(null); setDraft(null); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : "Action could not be saved."); }
  };
  return <div>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap gap-2">{["open","in_progress","done"].map(s=><StatusPill key={s} tone={s==="done"?"green":s==="in_progress"?"amber":"neutral"}>{s.replace("_"," ")}</StatusPill>)}</div><Button tone="outline" disabled={pending||!benefits.length} onClick={startCreate}><Plus className="h-3.5 w-3.5" /> Add action</Button></div>
    {editing && draft && <div className="mb-4 rounded-lg border border-[var(--teal)]/30 bg-[var(--wash)] p-4">
      <div className="mb-3 flex items-center justify-between"><b className="text-sm">{actions.some(a=>a.id===editing)?"Edit conversion action":"New conversion action"}</b><button type="button" onClick={()=>{setEditing(null);setDraft(null);}} aria-label="Close action editor"><X className="h-4 w-4" /></button></div>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Action" value={draft.title} onChange={v=>update("title",v)} /><Field label="Accountable owner" value={draft.owner} onChange={v=>update("owner",v)} /><Field label="Due date" type="date" value={draft.dueDate} onChange={v=>update("dueDate",v)} /><label className="block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Linked benefit</span><select className="vro-select w-full" value={draft.benefitId} onChange={e=>update("benefitId",e.target.value)}>{benefits.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        <label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Progress</span><select className="vro-select w-full" value={draft.status} onChange={e=>update("status",e.target.value)}><option value="open">Open</option><option value="in_progress">In progress</option><option value="done">Done</option></select></label>
        <label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Review cadence</span><select className="vro-select w-full" value={draft.cadence} onChange={e=>update("cadence",e.target.value)}><option value="once">One-time</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option></select></label>
        <Field label="Dependency / cause" value={draft.cause} onChange={v=>update("cause",v)} /><Field label="Supporting evidence / reference" type="textarea" value={draft.evidence} onChange={v=>update("evidence",v)} />
      </div>{draft.status==="done"&&draft.evidence.trim().length<10&&<p className="mt-2 text-xs text-[var(--amberInk)]">Add at least 10 characters of supporting result before completing.</p>}
       {unchanged&&<p role="status" className="mt-2 text-xs text-[var(--muted)]">Make a change or add supporting evidence before saving.</p>}{error&&<p role="alert" className="mt-2 text-xs text-[var(--red)]">{error}</p>}<div className="mt-3 flex justify-end"><Button disabled={pending||unchanged||!draft.title.trim()||!draft.owner.trim()||!draft.cause.trim()||(draft.status==="done"&&draft.evidence.trim().length<10)} onClick={()=>void submit()}><Save className="h-3.5 w-3.5" /> Save action</Button></div>
    </div>}
    <div className="space-y-2">{actions.map(a=><article key={a.id} className="rounded-lg border border-[var(--line)] bg-[var(--panel)] p-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-semibold">{a.title}</h3><StatusPill tone={a.status==="done"?"green":a.status==="in_progress"?"amber":"neutral"}>{a.status.replace("_"," ")}</StatusPill></div><div className="mt-1 text-xs text-[var(--muted)]">{benefits.find(b=>b.id===a.benefitId)?.name} · {a.owner}</div><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{a.cause}</p><div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[var(--muted)]"><span className="inline-flex items-center gap-1"><CalendarClock className="h-3 w-3" /> Due {a.dueDate}</span><span>{a.cadence} review</span>{a.evidence&&<span className="inline-flex items-center gap-1"><Check className="h-3 w-3" /> Evidence recorded</span>}</div></div><Button tone="ghost" disabled={pending} onClick={()=>startEdit(a)}><PencilLine className="h-3.5 w-3.5" /> Edit</Button></div>
      {a.evidence && <p className="mt-3 break-words border-t border-[var(--line)] pt-2 text-xs text-[var(--muted)]">Result / evidence: {a.evidence}</p>}
      {!!vroActionHistory({ events }, a.id).length && <details className="mt-3 text-xs"><summary className="cursor-pointer font-semibold">Action and resolution history</summary><ol className="mt-2 space-y-2">{vroActionHistory({ events }, a.id).map(h => <li key={h.id} className="border-l-2 border-[var(--line)] pl-3"><b>{h.action.status.replace("_", " ")}</b> · {h.actor} · {new Date(h.at).toLocaleString()}<p className="mt-1 text-[var(--muted)]">{h.action.owner} · due {h.action.dueDate} · {h.action.cause}</p>{h.action.evidence && <p className="mt-1 break-words">{h.action.evidence}</p>}</li>)}</ol></details>}
    </article>)}</div>{!actions.length&&<div className="rounded-lg border border-dashed border-[var(--line)] py-8 text-center text-sm text-[var(--muted)]">No conversion actions have been recorded.</div>}
    {savedId&&<p role="status" className="mt-2 text-xs text-[var(--teal)]">Action saved to the workspace.</p>}
  </div>;
}
