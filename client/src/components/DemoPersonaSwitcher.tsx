import { useState } from "react";
import { tenantFetch } from "@/lib/queryClient";

type Persona = { id: string; name: string; title: string; role: "admin" | "cfo" | "editor" };

export function DemoPersonaSwitcher({
  configId,
  enabled,
  personas,
  activePersonaId,
  onChanged,
}: {
  configId: string;
  enabled: boolean;
  personas: Persona[];
  activePersonaId: string | null;
  onChanged: () => Promise<unknown> | unknown;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (!enabled || personas.length === 0) return null;

  async function changePersona(personaId: string) {
    setSaving(true);
    setError("");
    try {
      const response = await tenantFetch("/api/vro/demo-personas/active", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-config-id": configId },
        body: JSON.stringify({ personaId: personaId || null }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Request failed (${response.status})`);
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to change demo identity.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#cbd9ce] bg-[#f4f8f3] px-3 py-2.5" aria-label="Development demo identity">
    <div>
      <p className="text-xs font-semibold text-[#36594e]">Development demo identity</p>
      <p className="mt-0.5 text-[11px] text-[#718078]">Actions use the selected role in Allianz development only.</p>
      {error && <p role="alert" className="mt-1 text-[11px] text-[#a25343]">{error}</p>}
    </div>
    <label className="flex items-center gap-2 text-xs font-medium text-[#40564a]">
      <span>Act as</span>
      <select
        aria-label="Act as demo persona"
        className="rounded-md border border-[#d5dfd7] bg-white px-2.5 py-2 text-xs"
        value={activePersonaId || ""}
        disabled={saving}
        onChange={event => void changePersona(event.target.value)}
      >
        <option value="">My signed-in account</option>
        {personas.map(persona => <option key={persona.id} value={persona.id}>
          {persona.name} — {persona.title} ({persona.role === "admin" ? "Admin" : persona.role === "cfo" ? "CFO reviewer" : "Editor"})
        </option>)}
      </select>
      {saving && <span aria-live="polite" className="text-[11px] text-[#718078]">Saving…</span>}
    </label>
  </section>;
}
