import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { tenantFetch } from "@/lib/queryClient";
import { useCompanyConfig } from "@/lib/company-config-context";
import { BUPA_GROUP_ID } from "@shared/bupaGroupReport";
import type { searchBupaReport } from "@shared/bupaReportLibrary";
import type { BupaReportProfile } from "@/hooks/useBupaGroupReport";

export function BupaAnnualReportLibrary({report}:{report:BupaReportProfile}) {
  const {id}=useCompanyConfig();
  const [open,setOpen]=useState(false),[input,setInput]=useState(""),[q,setQuery]=useState(""),[section,setSection]=useState(""),[page,setPage]=useState(0);
  const query=useQuery<ReturnType<typeof searchBupaReport>&{configId:string}>({
    queryKey:["bupa-report-library",id,q,section,page],enabled:open&&id===BUPA_GROUP_ID,
    queryFn:async()=>{
      const params=new URLSearchParams({q,section,page:String(page)});
      const res=await tenantFetch(`/api/bupa-group/report/pages?${params}`,{headers:{"x-config-id":id}});
      if(!res.ok) throw new Error("Report pages could not be loaded.");
      const data=await res.json();if(data.configId!==id) throw new Error("Report belongs to another company.");
      return data;
    },
  });
  if(!report.library||id!==BUPA_GROUP_ID) return null;
  return <details className="mt-4 rounded-lg border p-3" data-testid="bupa-report-library" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold text-sm">Search the complete annual report · {report.library.pageCount} pages</summary>
    <div className="mt-4 space-y-4">
      <form className="flex flex-col gap-2 sm:flex-row" onSubmit={e=>{e.preventDefault();setPage(0);setQuery(input.trim())}}>
        <input aria-label="Search annual report" data-testid="bupa-report-search" maxLength={160} className="min-w-0 flex-1 rounded border px-3 py-2 text-sm" placeholder="Search revenue, risks, staff, investments…" value={input} onChange={e=>setInput(e.target.value)} />
        <select aria-label="Report section" className="max-w-full rounded border px-2 py-2 text-sm" value={section} onChange={e=>{setSection(e.target.value);setPage(0)}}>
          <option value="">All sections</option>{Object.keys(report.library.sections).map(s=><option key={s}>{s}</option>)}
        </select>
        <Button type="submit" size="sm" data-testid="bupa-report-search-submit">Search report</Button>
      </form>
      {query.isLoading&&<p role="status" className="text-sm">Loading report pages…</p>}
      {query.error&&<p role="alert" className="text-sm text-red-700">{query.error.message}</p>}
      {query.data&&<>
        <p className="text-xs text-slate-500" data-testid="bupa-report-result-count">{query.data.total} matching pages of {report.library.pageCount}</p>
        {query.data.total===0&&<p className="text-sm">No pages match this search.</p>}
        {query.data.pages.map(p=><details key={p.pdfPage} className="rounded border p-3" data-testid={`bupa-report-page-${p.pdfPage}`}>
          <summary className="cursor-pointer text-sm font-medium">{p.section} · {p.printedPage===null?`PDF page ${p.pdfPage}`:`Report page ${p.printedPage}`}</summary>
          <a className="my-3 inline-block text-sm text-sky-700 underline" href={`${report.documentUrl}#page=${p.pdfPage}`} target="_blank" rel="noreferrer">Open original report page</a>
          <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words font-sans text-sm text-slate-600">{p.text}</pre>
        </details>)}
        <div className="flex items-center justify-between">
          <Button size="sm" variant="outline" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous pages</Button>
          <span className="text-xs">Page {page+1} of {Math.max(1,Math.ceil(query.data.total/query.data.pageSize))}</span>
          <Button size="sm" variant="outline" disabled={(page+1)*query.data.pageSize>=query.data.total} onClick={()=>setPage(p=>p+1)}>Next pages</Button>
        </div>
      </>}
    </div>
  </details>;
}
