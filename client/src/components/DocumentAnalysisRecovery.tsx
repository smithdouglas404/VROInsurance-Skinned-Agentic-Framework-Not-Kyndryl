import { isDocumentAnalysisAccessError } from "@/lib/documentUpload";

export function DocumentAnalysisRecovery({ error, reconnecting, onReconnect }: {
  error: unknown;
  reconnecting: boolean;
  onReconnect: () => void;
}) {
  if (!isDocumentAnalysisAccessError(error)) return null;
  return (
    <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" data-testid="document-analysis-access-required">
      <p className="font-semibold">{error.status === 401 ? "Sign-in required" : "Platform access required"}</p>
      <p>Status checks are paused. Your draft and selected files remain here. The last known analysis state may be out of date; this does not mean analysis failed.</p>
      <p>Sign in with platform administrator access in another tab, then reconnect to check the existing job. Reconnect only reads status; it never uploads files or restarts analysis.</p>
      <a className="mr-4 underline" href="/api/login" target="_blank" rel="noopener noreferrer">Sign in in another tab</a>
      <button type="button" className="mt-3 rounded border px-3 py-2" disabled={reconnecting} onClick={onReconnect}>{reconnecting ? "Checking access…" : "Reconnect"}</button>
    </div>
  );
}