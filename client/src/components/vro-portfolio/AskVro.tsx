import { useState } from "react";
import { ArrowUpRight, MessageCircle, Send } from "lucide-react";
import type { VroBenefit } from "@shared/vroPortfolio";
import type { VroStreamSummary } from "@/hooks/useVroPortfolio";
import type { VroProjectSummary } from "@shared/vroPortfolio";
import { Button, Eyebrow, Panel } from "./ui";
import { formatCompactCurrency } from "@shared/compactCurrency";

export function AskVro({ streams, projects, benefits, answer, pending, ask, onError }: {
  streams: VroStreamSummary[]; projects: VroProjectSummary[]; benefits: VroBenefit[];
  answer?: { answer: string; references: { label: string; href: string }[] } | null;
  pending: boolean; ask: (question: string, benefitId?: string, projectIds?: string[]) => Promise<unknown>; onError: (error: string | null) => void;
}) {
  const [question, setQuestion] = useState("");
  const [context, setContext] = useState("company");
  const [selectedBenefit, setSelectedBenefit] = useState(benefits[0]?.id ?? "");
  const [selectedProject, setSelectedProject] = useState("");
  const [stream, setStream] = useState("");
  const [asking, setAsking] = useState(false);
  const displayAnswer = answer?.answer.replace(/([€£$])(-?[\d,]+(?:\.\d+)?)(?![\d.,MBK])/g, (match, symbol, amount) => {
    const value = Number(amount.replaceAll(",", ""));
    return Math.abs(value) >= 1_000_000 ? formatCompactCurrency(value, symbol === "€" ? "EUR" : symbol === "£" ? "GBP" : "USD") : match;
  });
  const submit = async () => {
    if (!question.trim() || pending || asking) return;
    setAsking(true); onError(null);
    try {
      if ((context === "project" && !selectedProject) || (context === "stream" && !stream) || (context === "benefit" && !selectedBenefit)) throw new Error("Select the context before asking VRO.");
      const projectIds = context === "project" && selectedProject ? [selectedProject] : context === "stream" && stream ? projects.filter(p=>p.valueStreamId===stream||streams.find(s=>s.id===stream)?.projects.division.some(d=>d.id===p.id)||streams.find(s=>s.id===stream)?.projects.theme.some(t=>t.id===p.id)).map(p=>p.id) : undefined;
      await ask(question.trim(), context==="benefit" ? selectedBenefit : undefined, projectIds);
    } catch(e) { onError(e instanceof Error?e.message:"Ask VRO did not complete."); }
    finally { setAsking(false); }
  };
  return <Panel><div className="flex items-start justify-between gap-3"><div><Eyebrow>Contextual assistant · on demand</Eyebrow><h2 className="mt-1 text-xl font-semibold">Ask VRO</h2><p className="mt-1 text-sm text-[var(--muted)]">Grounded in selected Allianz portfolio records. Answers cite the scope used.</p></div><MessageCircle className="h-5 w-5 text-[var(--teal)]" /></div>
    <div className="mt-4 grid gap-3 sm:grid-cols-2"><label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Context</span><select className="vro-select w-full" value={context} onChange={e=>setContext(e.target.value)}><option value="company">Company portfolio</option><option value="stream">Value stream</option><option value="project">Project</option><option value="benefit">Benefit</option></select></label>
      {context==="stream"&&<label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Value stream</span><select className="vro-select w-full" value={stream} onChange={e=>setStream(e.target.value)}><option value="">Select stream</option>{streams.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      {context==="project"&&<label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Project</span><select className="vro-select w-full" value={selectedProject} onChange={e=>setSelectedProject(e.target.value)}><option value="">Select project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      {context==="benefit"&&<label><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Benefit</span><select className="vro-select w-full" value={selectedBenefit} onChange={e=>setSelectedBenefit(e.target.value)}>{benefits.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}</div>
    <label className="mt-3 block"><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[var(--muted)]">Question</span><textarea value={question} onChange={e=>setQuestion(e.target.value)} rows={3} maxLength={2000} placeholder="What is blocking cash conversion in the policy servicing initiative?" className="vro-input w-full resize-y" /></label>
    <div className="mt-3 flex justify-end"><Button disabled={pending||asking||!question.trim()||(context==="project"&&!selectedProject)||(context==="stream"&&!stream)} onClick={()=>void submit()}><Send className="h-3.5 w-3.5" /> {asking||pending?"Asking…":"Ask VRO"}</Button></div>
    {answer&&<div className="mt-4 rounded-lg border border-[var(--line)] bg-[var(--wash)] p-4"><div className="flex items-center gap-2 text-xs font-bold"><MessageCircle className="h-3.5 w-3.5 text-[var(--teal)]" /> Answer · configured AI</div><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{displayAnswer}</p><div className="mt-3 border-t border-[var(--line)] pt-3"><Eyebrow>Records supplied to the response</Eyebrow><div className="mt-2 flex flex-wrap gap-2">{answer.references.map((r,i)=><a key={`${r.href}-${i}`} href={r.href} className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1.5 text-xs text-[var(--teal)] hover:underline">{r.label}<ArrowUpRight className="h-3 w-3" /></a>)}</div></div></div>}
  </Panel>;
}
