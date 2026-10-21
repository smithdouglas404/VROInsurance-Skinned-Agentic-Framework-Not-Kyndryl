import type { ReactNode } from "react";
import { Check } from "lucide-react";

export function PortfolioShell({ children, header, right, sidebar }: { children: ReactNode; header: ReactNode; right: ReactNode; sidebar: ReactNode }) {
  return <div className="vro-app min-h-[100dvh]">
    <style>{`
      .vro-app{--ink:#203a3c;--muted:#71817d;--teal:#337b70;--green:#48785c;--amber:#c08b3c;--amberWash:#f8efd9;--amberInk:#8d672b;--red:#a75c4f;--line:#dce5dd;--panel:#fcfcf7;--wash:#f2f5ef;--mist:#eaf0e9;--skeleton:#e6ece5;--deep:#173b3e;--deepText:#f3f5e9;--deepMuted:#b9cdc4;color:var(--ink);background:#eff3ec;font-family:var(--font-body, "DM Sans", sans-serif)}
      .vro-header{border-color:var(--line);background:rgba(252,252,247,.96);color:var(--ink);backdrop-filter:blur(12px)}
      .vro-panel{border-color:var(--line);background:var(--panel);box-shadow:0 8px 24px rgba(32,58,60,.045)}
      .vro-panel.vro-featured{background:var(--deep);color:var(--deepText)}
      .vro-featured .vro-display{color:var(--deepText)}
      .vro-featured>div:first-child{color:var(--deepMuted)}
      .vro-display{font-family:var(--font-display, Georgia, serif);font-weight:600;letter-spacing:-.055em;color:var(--ink)}
      .vro-button{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;border-radius:.45rem;padding:.58rem .82rem;font-size:.75rem;font-weight:700;transition:background-color .15s ease,color .15s ease,transform .15s ease}
      .vro-button:not(:disabled):hover{transform:translateY(-1px)}.vro-button:disabled{cursor:not-allowed;opacity:.48}
      .vro-button-solid{background:#246b61;color:#fff}.vro-button-solid:not(:disabled):hover{background:#1b5b52}
      .vro-button-outline{border:1px solid #cedbd1;background:var(--panel);color:#45665f}.vro-button-outline:not(:disabled):hover{background:#edf4ee}
      .vro-button-ghost{background:transparent;color:#55716b}.vro-button-ghost:not(:disabled):hover{background:var(--mist)}
      .vro-input{border:1px solid var(--line);border-radius:.4rem;background:var(--panel);padding:.62rem .72rem;font-size:.82rem;color:var(--ink);outline:none}
      .vro-input:focus{border-color:var(--teal);box-shadow:0 0 0 3px rgba(51,123,112,.1)}
      .vro-select{max-width:100%;border:1px solid var(--line);border-radius:.4rem;background:var(--panel);padding:.56rem .65rem;font-size:.72rem;color:var(--ink);outline:none}
      .vro-pill{display:inline-flex;align-items:center;gap:.25rem;border-radius:999px;padding:.25rem .55rem;font-size:.62rem;font-weight:700;line-height:1.2;white-space:nowrap}
      .vro-pill-green{background:#e7f1e8;color:#3f7254}.vro-pill-amber{background:#f7efd9;color:#8d672b}.vro-pill-red{background:#f8e9e5;color:#9a5449}.vro-pill-neutral{background:#edf1ec;color:#677973}
      @media(max-width:640px){.vro-header{padding-inline:.7rem}.vro-header>.flex:last-child{gap:.35rem}.vro-header .vro-button{padding:.55rem}.vro-header .vro-pill{font-size:0}.vro-header .vro-pill:before{content:"";width:.4rem;height:.4rem;border-radius:50%;background:#56836d}}
      @media(prefers-reduced-motion:reduce){.vro-button{transition:none}}
    `}</style>
    <header className="vro-header sticky top-0 z-40 flex h-16 items-center justify-between gap-3 border-b px-4 sm:px-6"><div className="flex min-w-0 items-center gap-3">{header}</div><div className="flex shrink-0 items-center gap-2">{right}</div></header><div className="flex min-h-[calc(100dvh-4rem)]">{sidebar}<div className="min-w-0 flex-1">{children}</div></div></div>;
}

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`vro-panel rounded-xl border p-5 sm:p-6 ${className}`}>{children}</section>;
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <div className="text-[10px] font-bold uppercase tracking-[.15em] text-[var(--muted)]">{children}</div>;
}

export function Button({ children, onClick, disabled, tone = "solid", className = "", type = "button" }: {
  children: ReactNode; onClick?: () => void; disabled?: boolean; tone?: "solid" | "outline" | "ghost"; className?: string; type?: "button" | "submit";
}) {
  return <button type={type} onClick={onClick} disabled={disabled} className={`vro-button vro-button-${tone} ${className}`}>{children}</button>;
}

export function Field({ label, value, onChange, type = "text", suffix, min, max, step, disabled = false }: {
  label: string; value: string; onChange: (value: string) => void; type?: string; suffix?: string; min?: number; max?: number; step?: number; disabled?: boolean;
}) {
  return <label className="block min-w-0"><span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[.1em] text-[var(--muted)]">{label}</span><span className={`flex items-center rounded-md border border-[var(--line)] bg-[var(--panel)] focus-within:border-[var(--teal)] ${disabled ? "opacity-60" : ""}`}>{type === "textarea" ? <textarea disabled={disabled} value={value} onChange={e=>onChange(e.target.value)} className="vro-input w-full resize-y border-0" rows={3} /> : <input disabled={disabled} type={type} value={value} min={min} max={max} step={step} onChange={e=>onChange(e.target.value)} className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm outline-none" />}{suffix && <span className="pr-3 text-xs text-[var(--muted)]">{suffix}</span>}</span></label>;
}

export function StatusPill({ children, tone = "neutral" }: { children: ReactNode; tone?: "green" | "amber" | "red" | "neutral" }) {
  return <span className={`vro-pill vro-pill-${tone}`}>{tone === "green" && <Check className="h-3 w-3" />}{children}</span>;
}
